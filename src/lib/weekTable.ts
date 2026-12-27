import { Effect } from "effect";
import type { BenchmarkPoint, Plan } from "#/domain/model";
import {
	type RankedRecommendation as Ranked,
	recommendPlans,
} from "#/domain/recommend";
import type { PlanValue } from "#/domain/value";
import { type FitInputs, fitWorkload } from "./fit";
import { shelvedPlans } from "./shelf";
import type { PlanVerdict } from "./verdictCopy";
import { formatShare } from "./weekCopy";

/** The narrowest screen with room for a column. */
export type ColumnRoom = "any" | "phone" | "tablet" | "desktop";

/** A size of week, and what holds it for the least money. */
export type SizeColumn = {
	amount: number;
	/** Whether it is the visitor's own week. */
	own: boolean;
	room: ColumnRoom;
	/** What the week costs per token, over a month. */
	apiUsdPerMonth: number;
	/** A plan's id, "api" where paying per token costs less, and null for a week
	 * that no plan holds. */
	cheapest: string | null;
	/** How each plan's box does on it, by the plan's id. */
	boxes: ReadonlyMap<string, PlanVerdict>;
};

export type WeekTable = {
	columns: SizeColumn[];
	/** Cheapest first. */
	plans: Plan[];
};

/** How many round sizes the table has, and which of them a phone and a tablet
 * keep. */
const SIZES = 10;
const PHONE_SIZES = [2, 4, 6, 8];
const TABLET_SIZES = [0, 2, 4, 6, 8, 9];

/** 1, 2, 5, 10, 25, 50, 100, 250, and so on. */
function roundSize(place: number): number {
	return Math.floor([1, 2.5, 5][place % 3] * 10 ** Math.floor(place / 3));
}

/** Round sizes of week, up to the first that the largest box doesn't hold. */
export function weekSizes(largest: number): number[] {
	let end = SIZES - 1;
	while (roundSize(end) <= largest) end++;
	return Array.from({ length: SIZES }, (_, i) =>
		roundSize(end - SIZES + 1 + i),
	);
}

/** Two weeks this close, as a ratio, can read the same at a column's head. */
const SAME_SIZE = 0.01;

function apart(a: number, b: number): number {
	return Math.abs(Math.log(a / b));
}

/** The index of the size nearest to an amount, as a ratio. */
function nearestTo(amount: number, sizes: readonly number[]): number {
	const gaps = sizes.map((size) => apart(size, amount));
	return gaps.indexOf(Math.min(...gaps));
}

/** The screen each size needs, where that is less than a desktop. On a phone
 * the visitor's own week takes the place of the nearest size, and the smallest
 * phone leaves out one of the middle two. */
function roomsFor(
	own: number,
	sizes: readonly number[],
): ReadonlyMap<number, ColumnRoom> {
	const small = PHONE_SIZES.map((i) => sizes[i]);
	const phone = small.with(nearestTo(own, small), own);
	const spare = phone[1] === own ? phone[2] : phone[1];
	return new Map<number, ColumnRoom>([
		...TABLET_SIZES.map((i) => [sizes[i], "tablet"] as const),
		...phone.map((size) => [size, "any"] as const),
		[spare, "phone"],
	]);
}

/** The sizes and the visitor's own week among them, each with the screen it
 * needs. A size that is all but their week gives way to it. */
export function sizesWith(
	own: number,
	largest: number,
): Pick<SizeColumn, "amount" | "own" | "room">[] {
	const sizes = weekSizes(largest).map((size) =>
		apart(size, own) < SAME_SIZE ? own : size,
	);
	const rooms = roomsFor(own, sizes);
	return [...new Set([...sizes, own])]
		.sort((a, b) => a - b)
		.map((amount) => ({
			amount,
			own: amount === own,
			room: rooms.get(amount) ?? "desktop",
		}));
}

function cheapestIn({ apiCheaper, fits }: Ranked): string | null {
	return apiCheaper ? "api" : (fits.at(0)?.plan.id ?? null);
}

/** Every plan that can be sized against ten round sizes of the visitor's week
 * and the week itself, whatever the budget. */
export function weekTable({
	plans,
	points,
	inputs,
	result,
}: {
	plans: readonly PlanValue[];
	points: readonly BenchmarkPoint[];
	inputs: FitInputs;
	/** The recommendation for the visitor's own week. */
	result: Ranked;
}): WeekTable {
	function rankedAt(amount: number): Ranked {
		const workload = fitWorkload({ ...inputs, amount, budget: null });
		const sized = Effect.runSync(recommendPlans({ plans, points, workload }));
		if (sized.kind === "ranked") return sized;
		throw new Error("A week has a price at one size and none at another");
	}
	const reaches = result.reaches.map(({ weeks }) => weeks * inputs.amount);
	const columns = sizesWith(inputs.amount, Math.max(0, ...reaches)).map(
		({ amount, own, room }) => {
			const ranked = rankedAt(amount);
			const boxes = shelvedPlans(ranked, null);
			return {
				amount,
				own,
				room,
				apiUsdPerMonth: ranked.apiUsdPerMonth,
				cheapest: cheapestIn(ranked),
				boxes: new Map(boxes.map((box) => [box.plan.id, box])),
			};
		},
	);
	return {
		columns,
		plans: [...columns[0].boxes.values()].map(({ plan }) => plan),
	};
}

/** What a box says about a week: "63% left", or "holds 42%" when it is too
 * small. */
export function roomWords(verdict: PlanVerdict): string {
	return verdict.kind === "fits"
		? `${formatShare(1 - verdict.capUse)} left`
		: `holds ${formatShare(verdict.weeks)}`;
}
