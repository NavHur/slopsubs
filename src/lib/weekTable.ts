import { byPrice } from "#/domain/pay-off";
import type { RankedRecommendation as Ranked } from "#/domain/recommend";
import type { FitInputs } from "./fit";
import { formatShortCost } from "./format";
import type { Column } from "./lineup";
import { roomLeft } from "./verdictCopy";
import { costBeside, formatShare } from "./weekCopy";

/** The narrowest table with room for a column. */
export type ColumnRoom = "any" | "phone" | "tablet" | "desktop";

/** A size of week, and what holds it for the least money. */
export type SizeColumn = {
	amount: number;
	/** Whether it is the visitor's own week. */
	own: boolean;
	room: ColumnRoom;
	/** How many of the visitor's own weeks it makes. */
	ownWeeks: number;
	/** What it costs per token, over a month. */
	perToken: string;
	/** A plan's id, "api" where paying per token costs less than every plan that
	 * holds it, or null when no plan within the budget does. */
	cheapest: string | null;
};

/** A plan that can be sized, with how many of the visitor's weeks it holds. */
export type SizedPlan = Ranked["reaches"][number];

export type WeekTable = {
	columns: SizeColumn[];
	/** The plans that aren't compared, cheapest first: the ones within the
	 * budget, and the one the visitor pays for. */
	others: SizedPlan[];
};

type TableChoice = {
	/** The compared plans, which the table lists first. */
	compared: readonly Column[];
	/** Whether paying per token stands beside the plans. */
	showsApi: boolean;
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

/** Ten round sizes of week, the last the first above the largest box, or 1,000
 * if that is larger. */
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

/** What covers a week for the least money, and its cost per token. */
function cheapestFor(
	{ ownWeeks, perTokenUsd }: { ownWeeks: number; perTokenUsd: number },
	{
		plans,
		budget,
		showsApi,
	}: {
		/** Cheapest first, whatever the budget. */
		plans: readonly SizedPlan[];
		budget: number;
		showsApi: boolean;
	},
): Pick<SizeColumn, "cheapest" | "perToken"> {
	const plan = plans.find(({ weeks }) => weeks >= ownWeeks)?.plan;
	const price = plan?.monthlyPriceUsd ?? 0;
	if (showsApi && perTokenUsd < price)
		return {
			cheapest: "api",
			perToken: costBeside(perTokenUsd, (value) => Number(value < price)),
		};
	return {
		cheapest: plan && price <= budget ? plan.id : null,
		perToken: formatShortCost(perTokenUsd),
	};
}

/** Every plan that can be sized against ten round sizes of the visitor's week
 * and the week itself. A week of another size takes each plan's cap, and costs
 * per token, in proportion to the visitor's own. */
export function weekTable(
	inputs: Pick<FitInputs, "amount" | "budget" | "have">,
	{ reaches, apiUsdPerMonth }: Ranked,
	{ compared, showsApi }: TableChoice,
): WeekTable {
	const { amount: ownAmount, have } = inputs;
	const budget = inputs.budget ?? Infinity;
	const plans = [...reaches].sort(byPrice);
	const first = new Set(compared.map(({ plan }) => plan.id));
	const listed = plans.filter(
		({ plan: { id, monthlyPriceUsd } }) =>
			monthlyPriceUsd <= budget || first.has(id) || id === have,
	);
	const largest = Math.max(0, ...listed.map(({ weeks }) => weeks * ownAmount));
	const columns = sizesWith(ownAmount, largest).map(({ amount, own, room }) => {
		const ownWeeks = amount / ownAmount;
		const perTokenUsd = apiUsdPerMonth * ownWeeks;
		const { cheapest, perToken } = cheapestFor(
			{ ownWeeks, perTokenUsd },
			{ plans, budget, showsApi },
		);
		return { amount, own, room, ownWeeks, cheapest, perToken };
	});
	return { columns, others: listed.filter(({ plan }) => !first.has(plan.id)) };
}

/** What a box says about a week, by how many like it the box holds: "63% left",
 * or "holds 42%" when it is too small. */
export function roomWords(weeks: number): string {
	return weeks >= 1
		? `${formatShare(roomLeft(weeks))} left`
		: `holds ${formatShare(weeks)}`;
}
