import * as Schema from "effect/Schema";
import * as SchemaTransformation from "effect/SchemaTransformation";
import * as Struct from "effect/Struct";
import { leaderboards, plans } from "#/data";
import {
	BENCHMARK_IDS,
	REASONING_LEVELS,
	type ReasoningLevel,
	SUPERSEDED_AA_EVAL,
} from "#/domain/enums";
import type { FamilyId, PlanId } from "#/domain/model";
import { COVERED_FAMILIES, frontierTier } from "./families";
import { FitSearchSchema } from "./fit";
import { PINNABLE_CHARTS } from "./pinnable-charts";
import { knownItems, optionalValid, withFallback } from "./search-schema";

export type { ReasoningLevel };

export type PinnableChart = (typeof PINNABLE_CHARTS)[number];

/** What a link's `chart` can open the page on: the week at its top, or one of
 * the charts under it. */
const LINKED_SECTIONS = ["plan-fit", ...PINNABLE_CHARTS] as const;

/** Each chart's name, on its tab and its heading. */
export const CHART_NAMES = {
	"cost-vs-score": "Cost vs score",
	tradeoffs: "Cost, time, score",
	"tasks-per-week": "Tasks per week",
	"ranked-cost": "Cost per task",
} satisfies Record<PinnableChart, string>;

/**
 * A selection of IDs this version knows. A list that names only unknown IDs
 * comes from a stale link, so it reads as unset and the default applies; an
 * empty list stays a deliberate "none selected".
 */
function knownSelection<T extends string>(known: readonly T[]) {
	return knownItems(known, (kept, count) =>
		count > 0 && kept.length === 0 ? undefined : kept,
	);
}

/** AA's index replaced Terminal-Bench 4.0 with 4.1, so a link to the 4.0
 * benchmark opens its successor rather than the default benchmark. */
const SupersededBenchmark = Schema.Literal(SUPERSEDED_AA_EVAL.id).pipe(
	Schema.decodeTo(
		Schema.Literal(SUPERSEDED_AA_EVAL.successor),
		SchemaTransformation.transform({
			decode: () => SUPERSEDED_AA_EVAL.successor,
			encode: () => SUPERSEDED_AA_EVAL.id,
		}),
	),
);

const Benchmark = Schema.Union([
	Schema.Literals(BENCHMARK_IDS),
	SupersededBenchmark,
]);

/** How a link names a pricing: a plan's ID, or `api`. */
const LINKED_PRICINGS = new Set(["api", ...plans.map((p) => p.id)]);
/** Every benchmark row a point can stand for, on any leaderboard. */
const LINKED_ROWS = new Set(
	Object.values(leaderboards).flatMap((board) => board.models.map((m) => m.id)),
);

/** IDs hold no dots, so a dot joins them and survives a URL unescaped. */
const REF_SEPARATOR = ".";

/**
 * How a link names a point: its line's pricing, then its benchmark row, as
 * in `claude-max-20x.claude-fable-5-2-high`. A line's key is
 * `family@pricing`, and the row already names the family.
 */
export function pointRef(lineKey: string, rowId: string): string {
	const pricing = lineKey.slice(lineKey.indexOf("@") + 1);
	return `${pricing}${REF_SEPARATOR}${rowId}`;
}

function isKnownPointRef(ref: string): boolean {
	const [pricing = "", row = "", ...rest] = ref.split(REF_SEPARATOR);
	return (
		rest.length === 0 && LINKED_PRICINGS.has(pricing) && LINKED_ROWS.has(row)
	);
}

/** The chart a pin is on, and the pinned point. */
function splitPin(pin: string) {
	const at = pin.indexOf(REF_SEPARATOR);
	return { chart: pin.slice(0, at), point: pin.slice(at + 1) };
}

function isPinnableChart(chart: string): chart is PinnableChart {
	return PINNABLE_CHARTS.some((c) => c === chart);
}

/** A point ref this version can read; it may still be off the chart. */
const PointRef = Schema.String.check(Schema.makeFilter(isKnownPointRef));
/** A chart, then a point ref on it. */
const PinRef = Schema.String.check(
	Schema.makeFilter((pin: string) => {
		const { chart, point } = splitPin(pin);
		return isPinnableChart(chart) && isKnownPointRef(point);
	}),
);

/** The trade-off chart's camera, as `yaw,pitch` in whole degrees. */
const CameraRef = Schema.String.check(
	Schema.isPattern(/^-?\d{1,3},-?\d{1,3}$/),
);

/**
 * Chart state, kept in the URL so every view is shareable. A value this
 * version does not know (a retired benchmark, a hand-edited link) falls back
 * to its default. The router validates search before passing it to the page.
 */
const ViewSearchSchema = Schema.Struct({
	benchmark: withFallback(Benchmark, "intelligence"),
	scale: withFallback(Schema.Literals(["log", "linear"]), "log"),
	pareto: withFallback(Schema.Boolean, false),
	api: withFallback(Schema.Boolean, true),
	/** Whether plans are valued with their usage promotions; see promos.ts. */
	promos: withFallback(Schema.Boolean, true),
	/** Model names at the right end of each line; off gives the plot more room. */
	labels: withFallback(Schema.Boolean, true),
	// Plain strings, not brands: structural sharing needs JSON shapes and reads a
	// brand as String's methods. selectedPlans and selectedFamilies return brands.
	plans: knownSelection<string>(plans.map((p) => p.id)),
	families: knownSelection<string>(COVERED_FAMILIES),
	hideReasoning: knownSelection(REASONING_LEVELS),
	/** The visitor's week; see fit.ts. */
	fit: optionalValid(FitSearchSchema),
	/** The open chart, which the page opens at. Unset is the pin's chart when
	 * there is a pin, else the first one, below the top of the page. */
	chart: optionalValid(Schema.Literals(LINKED_SECTIONS)),
	/** The pinned point: its chart, then its point ref, as in
	 * `cost-vs-score.claude-max-20x.claude-fable-5-2-high`. */
	pin: optionalValid(PinRef),
	/** The point held against the pin, on the pin's chart. */
	vs: optionalValid(PointRef),
	camera: optionalValid(CameraRef),
});
export type ViewSearch = typeof ViewSearchSchema.Type;

/** A held point means nothing without a pin, so it is dropped. */
function dropLoneHeld(view: ViewSearch): ViewSearch {
	return view.pin === undefined && view.vs !== undefined
		? { ...view, vs: undefined }
		: view;
}

export const parseViewSearch = Schema.decodeUnknownSync(
	ViewSearchSchema.pipe(
		Schema.decodeTo(
			Schema.toType(ViewSearchSchema),
			SchemaTransformation.transform({
				decode: dropLoneHeld,
				encode: (view) => view,
			}),
		),
	),
);

/** Every search key: any of them can change what the prerendered page draws. */
export const DRAWN_PARAMS = Object.keys(ViewSearchSchema.fields);

/** Params the charts' data doesn't depend on: the week's, which chart is
 * open, its pins, and the camera. */
export const NOT_CHARTED_PARAMS = [
	"fit",
	"chart",
	"pin",
	"vs",
	"camera",
] as const satisfies readonly (keyof ViewSearch)[];

/** What every chart draws from. */
export type ChartView = Omit<ViewSearch, (typeof NOT_CHARTED_PARAMS)[number]>;

/** A chart's pinned point and the one held against it, as point refs. */
export type LinkedPins = { pinned: string | null; held: string | null };

export const NO_LINKED_PINS: LinkedPins = { pinned: null, held: null };

/** The pins a view puts on `chart`; a pin on another chart leaves it none. */
export function linkedPinsOn(
	view: Pick<ViewSearch, "pin" | "vs">,
	chart: PinnableChart,
): LinkedPins {
	if (view.pin === undefined) return NO_LINKED_PINS;
	const { chart: on, point } = splitPin(view.pin);
	if (on !== chart) return NO_LINKED_PINS;
	return { pinned: point, held: view.vs ?? null };
}

/** The URL patch that puts `pins` on `chart`, in place of any other pin. */
export function pinsPatch(
	chart: PinnableChart,
	{ pinned, held }: LinkedPins,
): Pick<ViewSearch, "pin" | "vs" | "chart"> {
	if (pinned === null) {
		// The pin may be all that names this chart, so the chart stays named.
		const named = chart === PINNABLE_CHARTS[0] ? {} : { chart };
		return { pin: undefined, vs: undefined, ...named };
	}
	return {
		pin: `${chart}${REF_SEPARATOR}${pinned}`,
		vs: held ?? undefined,
	};
}

function pinnedChart(pin: ViewSearch["pin"]): PinnableChart | undefined {
	const chart = pin && splitPin(pin).chart;
	return chart && isPinnableChart(chart) ? chart : undefined;
}

/** The chart a link opens the page at; none for the top of the page. */
export function landingChart({
	chart,
	pin,
}: ViewSearch): PinnableChart | undefined {
	if (chart === "plan-fit") return undefined;
	return chart ?? pinnedChart(pin);
}

/** The one chart the page draws: the linked one, else the pin's, else the first. */
export function openChart({ chart, pin }: ViewSearch): PinnableChart {
	const linked = chart === "plan-fit" ? undefined : chart;
	return linked ?? pinnedChart(pin) ?? PINNABLE_CHARTS[0];
}

/** `href` opened at `chart`, dropping an invalid `pin` or `vs`. */
export function chartLink(href: string, chart: PinnableChart): string {
	const url = new URL(href);
	const { pin, vs } = parseViewSearch({
		pin: url.searchParams.get("pin"),
		vs: url.searchParams.get("vs"),
	});
	url.hash = "";
	url.searchParams.set("chart", chart);
	if (pin === undefined) url.searchParams.delete("pin");
	if (vs === undefined) url.searchParams.delete("vs");
	return url.href;
}

/** The view of a link with no query string: the one the page is prerendered with. */
export const DEFAULT_VIEW: ViewSearch = parseViewSearch({});

/** The params that always have a value. */
const DEFAULTED_PARAMS = [
	"benchmark",
	"scale",
	"pareto",
	"api",
	"promos",
	"labels",
] as const satisfies readonly (keyof ViewSearch)[];

/** The search params of a link to this view: only what differs from the default
 * one, whose link is then a bare path that the prerender follows. */
export function linkSearch(view: ViewSearch): Partial<ViewSearch> {
	return Struct.omit(
		view,
		DEFAULTED_PARAMS.filter((key) => view[key] === DEFAULT_VIEW[key]),
	);
}

/** The plans people compare first: each harness's headline tier. */
const DEFAULT_PLANS = ["claude-max-20x", "chatgpt-pro-200", "opencode-go"];

export function selectedPlans(view: ViewSearch): PlanId[] {
	const chosen = new Set(view.plans ?? DEFAULT_PLANS);
	return plans.filter((p) => chosen.has(p.id)).map((p) => p.id);
}

/**
 * Labs whose plans are bought for every model they serve, so selecting one
 * shows all its models: Muse Code's Wonder, Spark and Ember sit outside the default.
 */
const LABS_SHOWING_ALL_PLAN_MODELS = new Set(["meta"]);

/** Models a selected plan turns on, by the rule above. */
function familiesShownWith(planIds: readonly string[]): FamilyId[] {
	const selected = new Set(planIds);
	return plans
		.filter(
			(p) => selected.has(p.id) && LABS_SHOWING_ALL_PLAN_MODELS.has(p.lab),
		)
		.flatMap((p) => p.families);
}

/** The frontier and the models the selected plans turn on. */
function defaultFamilies(view: ViewSearch): FamilyId[] {
	const shown = familiesShownWith(selectedPlans(view));
	return COVERED_FAMILIES.filter(
		(f) => frontierTier(f) !== null || shown.includes(f),
	);
}

export function selectedFamilies(view: ViewSearch): FamilyId[] {
	return view.families
		? COVERED_FAMILIES.filter((f) => view.families?.includes(f))
		: defaultFamilies(view);
}

/**
 * The URL patch that toggles one plan. Selecting a plan that turns its models
 * on adds them to a hand-picked model list; an unset list's default already
 * follows the plans.
 */
export function planToggled(view: ViewSearch, id: PlanId): Partial<ViewSearch> {
	const current = selectedPlans(view);
	const next = toggled(current, id);
	const { families } = view;
	if (!families || current.includes(id)) return { plans: next };
	const picked = new Set(families);
	const added = familiesShownWith([id]).filter((f) => !picked.has(f));
	return { plans: next, families: [...families, ...added] };
}

/** A non-reasoning variant is a different mode, so it starts hidden. */
const DEFAULT_HIDDEN_REASONING: ReasoningLevel[] = ["none"];

export function hiddenReasoning(view: ViewSearch): ReasoningLevel[] {
	return view.hideReasoning ?? DEFAULT_HIDDEN_REASONING;
}

/** The URL patch that restores the default models and their filters. */
export const DEFAULT_MODELS_VIEW = {
	families: undefined,
	hideReasoning: undefined,
} satisfies Partial<ViewSearch>;

export function isDefaultModelsView(view: ViewSearch): boolean {
	return (
		sameMembers(selectedFamilies(view), defaultFamilies(view)) &&
		sameMembers(hiddenReasoning(view), DEFAULT_HIDDEN_REASONING)
	);
}

/** Both selections must contain distinct IDs. */
export function sameMembers<T>(a: readonly T[], b: readonly T[]): boolean {
	const members = new Set(b);
	return a.length === b.length && a.every((x) => members.has(x));
}

/** Whether every family in `group` is selected. */
export function allSelected<T>(selected: readonly T[], group: readonly T[]) {
	const chosen = new Set(selected);
	return group.length > 0 && group.every((x) => chosen.has(x));
}

/** Deselects the group when all of it is selected, else selects all of it. */
export function toggledGroup<T>(selected: readonly T[], group: readonly T[]) {
	const dropped = new Set(group);
	return allSelected(selected, group)
		? selected.filter((x) => !dropped.has(x))
		: [...new Set([...selected, ...group])];
}

export function toggled<T>(list: readonly T[], item: T): T[] {
	return list.includes(item) ? list.filter((x) => x !== item) : [...list, item];
}
