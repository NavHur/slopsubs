import { cn } from "cn";
import {
	type ReactNode,
	useEffect,
	useEffectEvent,
	useRef,
	useState,
} from "react";
import { flushSync } from "react-dom";
import { samples } from "#/data";
import type { FamilyId, Plan, PlanId } from "#/domain/model";
import { offerIdentity } from "#/domain/offer-identity";
import { planValue, usagePromotionsOn } from "#/domain/value";
import {
	familyColor,
	familyLab,
	familyLabId,
	familyMatches,
	familyName,
} from "#/lib/families";
import { plansPriced } from "#/lib/promos";
import type { PricingId, PricingStyle } from "#/lib/series";
import { isTextEntryTarget } from "#/lib/textEntry";
import {
	allSelected,
	type ChartView,
	COVERED_FAMILIES,
	FRONTIER_FAMILIES,
	FRONTIER_TIERS,
	frontierTier,
	NOTABLE_FAMILIES,
	toggled,
	toggledGroup,
} from "#/lib/view";
import {
	isValued,
	PlanMultiple,
	PlanPrice,
	PricingRow,
	PromotionLinks,
	type UsagePromotion,
	type ValuedPlan,
} from "./PricingRow";
import { PromoToggle } from "./PromoToggle";
import { ProviderLogo } from "./ProviderLogo";
import { ScrollRow } from "./ScrollRow";
import { Chip } from "./Segmented";

/** Splits plans by whether their weekly cap is known, working each out once. */
function byCapacity(plans: readonly Plan[]): {
	valued: ValuedPlan[];
	unmeasured: Plan[];
} {
	const valued: ValuedPlan[] = [];
	const unmeasured: Plan[] = [];
	for (const plan of plans) {
		const value = planValue(plan, samples);
		if (isValued(value)) valued.push(value);
		else unmeasured.push(plan);
	}
	return { valued, unmeasured };
}

/** What prices every chart counts: the API baseline, and promotions. */
function PricingGroup({
	view,
	onViewChange,
	apiStyle,
}: {
	view: PricingView;
	onViewChange: (patch: Partial<PricingView>) => void;
	apiStyle: PricingStyle | undefined;
}) {
	return (
		<div className="mb-3">
			<h3 className="mb-1 text-[12px] font-medium text-subtle">Pricing</h3>
			<PricingRow
				label="Pay per token (API)"
				checked={view.api}
				onChange={() => onViewChange({ api: !view.api })}
				lineStyle={apiStyle}
				detail={
					<span className="text-[11px] text-subtle">
						list price, plan models
					</span>
				}
				value={
					<span className="whitespace-nowrap tabular-nums text-[12px] text-fg">
						1×
					</span>
				}
			/>
			<PromoToggle view={view} onViewChange={onViewChange} />
		</div>
	);
}

type PricingView = Pick<ChartView, "api" | "promos">;

const PLAN_LIST_ID = "plans";
const PLANS_HEADING_ID = "plans-heading";

/**
 * The page's first Tab stop, shown only while focused: it moves focus past
 * the charts to the plans in the side panel. Below `lg` the panel is a sheet
 * whose opener comes a few stops in, so the link is left out there.
 */
export function SkipToPlans({
	onShowPlans,
}: {
	/** Selects the plans' tab, since a hidden list cannot take focus. */
	onShowPlans: () => void;
}) {
	return (
		<a
			href={`#${PLAN_LIST_ID}`}
			onClick={(event) => {
				event.preventDefault();
				flushSync(onShowPlans);
				const list = document.getElementById(PLAN_LIST_ID);
				const first = list?.querySelector<HTMLElement>("input[type=checkbox]");
				(first ?? list)?.focus();
			}}
			className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-sm focus:border focus:border-line focus:bg-panel focus:px-3 focus:py-2 focus:text-[14px] focus:font-medium focus:text-fg max-lg:hidden"
		>
			Skip to plans
		</a>
	);
}

/**
 * The checked plans, each a button that unchecks it. They keep to one row, so
 * checking a plan does not move the list under the pointer.
 */
function CheckedPlans({
	plans,
	onRemove,
}: {
	plans: readonly Plan[];
	onRemove: (plan: PlanId) => void;
}) {
	const listRef = useRef<HTMLUListElement>(null);
	const remove = (index: number, id: PlanId) => {
		const chips = listRef.current?.querySelectorAll("button");
		// The removed chip would take focus with it.
		const next =
			chips?.[index + 1] ??
			chips?.[index - 1] ??
			document.getElementById(PLAN_LIST_ID);
		next?.focus({ preventScroll: true });
		onRemove(id);
	};
	return (
		<div className="mb-3 flex h-7 items-center max-lg:h-11">
			{plans.length === 0 ? (
				<p className="text-[13px] text-muted">No plan selected.</p>
			) : (
				<ScrollRow className="w-full">
					<ul
						ref={listRef}
						aria-label="Selected plans"
						className="flex w-max gap-1.5"
					>
						{plans.map((plan, index) => (
							<li key={plan.id}>
								<button
									type="button"
									aria-label={`Remove ${plan.label}`}
									onClick={() => remove(index, plan.id)}
									className="flex h-7 items-center gap-1.5 whitespace-nowrap rounded-md border border-line px-2 text-[12px] text-fg transition-colors hover:border-subtle focus-visible:-outline-offset-2 max-lg:h-11 max-lg:px-3 max-lg:text-[14px]"
								>
									{plan.label}
									<span aria-hidden="true" className="text-subtle">
										×
									</span>
								</button>
							</li>
						))}
					</ul>
				</ScrollRow>
			)}
		</div>
	);
}

/** Splits a vendor's usage promotions into those on every plan, which its
 * heading names once, and each plan's others. */
export function vendorPromotions(group: readonly ValuedPlan[]) {
	const byPlan = group.map(({ plan }) =>
		usagePromotionsOn(plan, plan.families),
	);
	const offers = byPlan.map((promos) => new Set(promos.map(offerIdentity)));
	const sharedIds = new Set(
		[...(offers[0] ?? [])].filter((id) => offers.every((ids) => ids.has(id))),
	);
	const onEvery = (promo: UsagePromotion) =>
		sharedIds.has(offerIdentity(promo));
	return {
		shared: (byPlan[0] ?? []).filter(onEvery),
		rows: group.map((value, index) => ({
			value,
			promotions: byPlan[index].filter((promo) => !onEvery(promo)),
		})),
	};
}

type PlanRowsProps = {
	plans: readonly Plan[];
	selected: readonly PlanId[];
	/** How the chart draws each pricing it has lines for. */
	styles: ReadonlyMap<PricingId, PricingStyle>;
	view: PricingView;
	onViewChange: (patch: Partial<PricingView>) => void;
	onToggle: (plan: PlanId) => void;
};
export function PlanList(props: Omit<PlanRowsProps, "plans">) {
	return <PlanRows {...props} plans={plansPriced(props.view.promos)} />;
}
export function PlanRows({
	plans,
	selected,
	styles,
	view,
	onViewChange,
	onToggle,
}: PlanRowsProps) {
	const { valued, unmeasured } = byCapacity(plans);
	const checked = new Set(selected);
	const vendors = [...Map.groupBy(valued, (v) => v.plan.vendor)].map(
		([vendor, group]) => ({ vendor, ...vendorPromotions(group) }),
	);
	return (
		<section aria-labelledby={PLANS_HEADING_ID}>
			<h2 id={PLANS_HEADING_ID} className="sr-only">
				Plans
			</h2>
			<CheckedPlans
				plans={plans.filter((plan) => checked.has(plan.id))}
				onRemove={onToggle}
			/>
			<p className="mb-3 text-[11px] leading-4 text-subtle">
				Effective cost = API cost ÷ value multiple. The multiples are at full
				cap.
			</p>
			<PricingGroup
				view={view}
				onViewChange={onViewChange}
				apiStyle={styles.get("api")}
			/>
			<fieldset
				id={PLAN_LIST_ID}
				tabIndex={-1}
				className="min-w-0"
				aria-labelledby={PLANS_HEADING_ID}
			>
				{valued.length === 0 && (
					<p className="mb-3 text-[12px] leading-5 text-muted">
						No plan measured yet. Record <code>/usage</code> marks with{" "}
						<code>bun run measure</code> to plot one.
					</p>
				)}
				{vendors.map(({ vendor, shared, rows }) => (
					<div
						key={vendor}
						className="mb-3 grid grid-cols-[1fr_auto] gap-x-2 gap-y-1 text-[12px] text-muted"
					>
						<h3 className="font-medium text-subtle">{vendor}</h3>
						<div className="flex gap-2">
							<PromotionLinks promotions={shared} />
						</div>
						<ul className="col-span-2">
							{rows.map(({ value, promotions }) => (
								<li key={value.plan.id}>
									<PricingRow
										label={value.plan.label}
										checked={checked.has(value.plan.id)}
										onChange={() => onToggle(value.plan.id)}
										lineStyle={styles.get(value.plan.id)}
										detail={<PlanPrice plan={value.plan} />}
										value={
											<PlanMultiple value={value} promotions={promotions} />
										}
									/>
								</li>
							))}
						</ul>
					</div>
				))}
				{unmeasured.length > 0 && <UnmeasuredPlans plans={unmeasured} />}
			</fieldset>
		</section>
	);
}

function UnmeasuredPlans({ plans }: { plans: readonly Plan[] }) {
	return (
		<details className="group text-[13px] max-lg:text-[15px]">
			<summary className="cursor-pointer py-1 text-muted hover:text-fg max-lg:py-3">
				Not yet measured ({plans.length})
			</summary>
			{[...Map.groupBy(plans, (plan) => plan.vendor)].map(([vendor, group]) => (
				<div key={vendor} className="mt-2">
					<h3 className="text-[12px] font-medium text-subtle">{vendor}</h3>
					<ul>
						{group.map((plan) => (
							<UnmeasuredRow key={plan.id} plan={plan} />
						))}
					</ul>
				</div>
			))}
		</details>
	);
}

function UnmeasuredRow({ plan }: { plan: Plan }) {
	return (
		<li className="flex items-center gap-2 py-0.5 max-lg:min-h-11">
			<span className="min-w-0">
				<a
					href={plan.sourceUrl}
					target="_blank"
					rel="noreferrer"
					className="block min-h-6 truncate text-muted hover:text-fg"
				>
					{plan.label}
				</a>
				<span className="block text-[11px] leading-4 text-subtle">
					{plan.families.map(familyName).join(", ")}
				</span>
				<details className="text-[11px] leading-4 text-subtle">
					<summary
						aria-label={`Limits for ${plan.label}`}
						className="min-h-6 cursor-pointer max-lg:py-2"
					>
						Limits
					</summary>
					<p>{plan.limits}</p>
				</details>
			</span>
			<span className="ml-auto">
				<PlanPrice plan={plan} />
			</span>
		</li>
	);
}

/** Whether a "/" keydown should focus `input`, rather than being typed. */
function isSlashShortcut(
	event: KeyboardEvent,
	input: HTMLInputElement | null,
): boolean {
	if (event.key !== "/" || event.metaKey || event.ctrlKey) return false;
	if (isTextEntryTarget(event.target)) return false;
	// The panel is hidden on phones until the sheet opens.
	return input?.closest("aside")?.checkVisibility() === true;
}

/**
 * Focuses `input` on "/" unless the user is already typing somewhere. `reveal`
 * runs first, to show the input if its tab is hidden.
 */
function useSlashToFocus(
	input: React.RefObject<HTMLInputElement | null>,
	reveal: () => void,
) {
	const onReveal = useEffectEvent(reveal);
	useEffect(() => {
		const onKey = (event: KeyboardEvent) => {
			if (!isSlashShortcut(event, input.current)) return;
			event.preventDefault();
			flushSync(() => onReveal());
			input.current?.focus();
		};
		window.addEventListener("keydown", onKey);
		return () => window.removeEventListener("keydown", onKey);
	}, [input]);
}

function ModelSearch({
	query,
	onChange,
	onReveal,
}: {
	query: string;
	onChange: (query: string) => void;
	onReveal: () => void;
}) {
	const inputRef = useRef<HTMLInputElement>(null);
	useSlashToFocus(inputRef, onReveal);
	const onKeyDown = (event: React.KeyboardEvent) => {
		if (event.key !== "Escape" || query === "") return;
		// Clear the query first; a second Escape closes the phone sheet.
		event.nativeEvent.stopPropagation();
		onChange("");
	};
	return (
		<div className="flex min-w-0 flex-1 items-center gap-2 border-b border-line text-[13px] focus-within:border-muted max-lg:text-[15px]">
			<SearchIcon />
			<input
				ref={inputRef}
				type="search"
				value={query}
				onChange={(event) => onChange(event.target.value)}
				onKeyDown={onKeyDown}
				placeholder="Find models"
				aria-label="Find a model"
				className="min-w-0 flex-1 bg-transparent py-1.5 text-fg placeholder:text-subtle focus:outline-none max-lg:min-h-11 [&::-webkit-search-cancel-button]:hidden"
			/>
			{query === "" ? (
				<kbd className="font-sans text-[11px] text-subtle max-lg:hidden">/</kbd>
			) : (
				<button
					type="button"
					aria-label="Clear search"
					onClick={() => onChange("")}
					className="px-1 text-subtle hover:text-fg max-lg:min-h-11 max-lg:px-2"
				>
					×
				</button>
			)}
		</div>
	);
}

function SearchIcon() {
	return (
		<svg
			aria-hidden="true"
			viewBox="0 0 16 16"
			className="size-3.5 shrink-0 text-subtle"
			fill="none"
			stroke="currentColor"
			strokeWidth="1.5"
		>
			<circle cx="7" cy="7" r="4.5" />
			<path d="m10.5 10.5 3.5 3.5" strokeLinecap="round" />
		</svg>
	);
}

function ResetButton({
	disabled,
	onReset,
}: {
	disabled: boolean;
	onReset: () => void;
}) {
	return (
		<button
			type="button"
			aria-label="Reset models"
			title="Reset to the default models"
			disabled={disabled}
			onClick={onReset}
			className="-mr-1 p-1 text-subtle hover:text-fg disabled:opacity-40 disabled:hover:text-subtle max-lg:-mr-2 max-lg:p-3"
		>
			<svg
				aria-hidden="true"
				viewBox="0 0 16 16"
				className="size-3.5"
				fill="none"
				stroke="currentColor"
				strokeWidth="1.5"
				strokeLinecap="round"
				strokeLinejoin="round"
			>
				<path d="M2.5 8a5.5 5.5 0 1 0 1.6-3.9" />
				<path d="M2.5 2.5v2.5H5" />
			</svg>
		</button>
	);
}

/** The benchmark on the chart, and the families it has a score for. */
export type Coverage = {
	benchmarkName: string;
	scored: ReadonlySet<FamilyId>;
};

function FamilyRow({
	family,
	on,
	unscoredNote,
	onToggle,
}: {
	family: FamilyId;
	on: boolean;
	/** Why the family plots nothing on this benchmark, when it doesn't. */
	unscoredNote: string | undefined;
	onToggle: (family: FamilyId) => void;
}) {
	const title = `${familyName(family)} · ${familyLab(family)}`;
	return (
		<li>
			<button
				type="button"
				aria-pressed={on}
				title={unscoredNote ? `${title} · ${unscoredNote}` : title}
				onClick={() => onToggle(family)}
				className={cn(
					"flex w-full items-center gap-2 py-1 text-left text-[13px] hover:text-fg aria-pressed:text-fg max-lg:min-h-11 max-lg:text-[15px]",
					unscoredNote ? "text-subtle" : "text-muted",
				)}
			>
				<ProviderLogo lab={familyLabId(family)} />
				<span className="mr-auto">
					{familyName(family)}
					{unscoredNote && (
						<span className="ml-2 text-[11px] italic">{unscoredNote}</span>
					)}
				</span>
				<span
					className="size-2 rounded-full border"
					style={{
						borderColor: familyColor(family),
						background: on ? familyColor(family) : "transparent",
					}}
				/>
			</button>
		</li>
	);
}

type Selection = {
	selected: readonly FamilyId[];
	onSelect: (families: FamilyId[]) => void;
};

function unscoredNote(
	coverage: Coverage,
	family: FamilyId,
): string | undefined {
	if (coverage.scored.has(family)) return undefined;
	return `No ${coverage.benchmarkName} score`;
}

function FamilyGroup({
	title,
	families,
	selection,
	coverage,
	actions,
}: {
	title: string;
	families: readonly FamilyId[];
	selection: Selection;
	coverage: Coverage;
	actions?: React.ReactNode;
}) {
	const { selected, onSelect } = selection;
	const chosen = new Set(selected);
	return (
		<section aria-label={title} className="mb-3">
			<div className="mb-1 flex items-baseline justify-between gap-2">
				<h3 className="text-[12px] font-medium text-subtle">{title}</h3>
				{actions && <div className="flex gap-x-2.5">{actions}</div>}
			</div>
			{families.length === 0 && (
				<p className="py-1 text-[13px] text-muted">No model matches.</p>
			)}
			<ul>
				{families.map((family) => (
					<FamilyRow
						key={family}
						family={family}
						on={chosen.has(family)}
						unscoredNote={unscoredNote(coverage, family)}
						onToggle={(f) => onSelect(toggled(selected, f))}
					/>
				))}
			</ul>
		</section>
	);
}

/** Selects or clears a whole set of families at once. */
function GroupChip({
	label,
	group,
	selection,
}: {
	label: string;
	group: readonly FamilyId[];
	selection: Selection;
}) {
	const { selected, onSelect } = selection;
	return (
		<Chip
			label={label}
			on={allSelected(selected, group)}
			onClick={() => onSelect(toggledGroup(selected, group))}
		/>
	);
}

function FrontierTierChips({ selection }: { selection: Selection }) {
	return FRONTIER_TIERS.map((tier) => {
		const group = FRONTIER_FAMILIES.filter((f) => frontierTier(f) === tier);
		if (group.length === 0) return null;
		return (
			<GroupChip key={tier} label={tier} group={group} selection={selection} />
		);
	});
}

export function FamilyList({
	selected,
	filters,
	isDefault,
	coverage,
	onSelect,
	onReset,
	onReveal,
}: {
	selected: readonly FamilyId[];
	/** Controls that narrow what the chart plots, above the model list. */
	filters: ReactNode;
	isDefault: boolean;
	coverage: Coverage;
	onSelect: (families: FamilyId[]) => void;
	onReset: () => void;
	/** Shows this list, when the "/" shortcut is pressed with it hidden. */
	onReveal: () => void;
}) {
	const [query, setQuery] = useState("");
	const selection = { selected, onSelect };
	return (
		<section aria-labelledby="models-heading">
			<h2 id="models-heading" className="sr-only">
				Models
			</h2>
			<div className="mb-4 flex items-center gap-3">
				<ModelSearch query={query} onChange={setQuery} onReveal={onReveal} />
				<ResetButton disabled={isDefault} onReset={onReset} />
			</div>
			{filters}
			{query.trim() === "" ? (
				<>
					<FamilyGroup
						title="Frontier"
						families={FRONTIER_FAMILIES}
						selection={selection}
						coverage={coverage}
						actions={<FrontierTierChips selection={selection} />}
					/>
					<FamilyGroup
						title="Notable"
						families={NOTABLE_FAMILIES}
						selection={selection}
						coverage={coverage}
						actions={
							<GroupChip
								label="All"
								group={NOTABLE_FAMILIES}
								selection={selection}
							/>
						}
					/>
				</>
			) : (
				<FamilyGroup
					title="Results"
					families={COVERED_FAMILIES.filter((f) => familyMatches(f, query))}
					selection={selection}
					coverage={coverage}
				/>
			)}
		</section>
	);
}
