import { byPrice } from "#/domain/pay-off";
import type { RankedRecommendation as Ranked } from "#/domain/recommend";
import { usagePromotionsOn } from "#/domain/value";
import { formatDay, formatPrice } from "./format";
import type { PlanVerdict } from "./verdictCopy";

/** A plan's box: a square as large as the plan's cap for this week's work. */
export type ShelfBox = {
	verdict: PlanVerdict;
	/** Its side, as a part of the largest box's. */
	side: number;
	/** The side of the week's red square in it, on the same scale. */
	red: number;
};

/** The boxes that share a shelf, and how much of its width each needs. */
export type Shelf = { boxes: ShelfBox[]; needs: number[] };

/** Every plan to compare, cheapest first: the ones within the budget, and the
 * answer when it is over it. */
export function shelvedPlans(
	{ fits, short }: Ranked,
	answer: PlanVerdict | null,
): PlanVerdict[] {
	const plans = [...fits, ...short];
	const left = answer && !plans.some(({ plan }) => plan.id === answer.plan.id);
	return [...plans, ...(left ? [answer] : [])].sort(byPrice);
}

/** Boxes at one scale, by area. As the week grows they hold still, and the red
 * square in each grows until the box is full. */
export function shelfBoxes(plans: readonly PlanVerdict[]): ShelfBox[] {
	const most = Math.max(...plans.map(({ weeks }) => weeks));
	const week = Math.sqrt(1 / most);
	return plans.map((verdict) => {
		const side = Math.sqrt(verdict.weeks / most);
		return { verdict, side, red: Math.min(side, week) };
	});
}

/** The monthly prices at which a new shelf starts. */
const SHELF_PRICES = [50, 150];
/** The largest box's part of a shelf's width; `--unit` in styles.css is it. */
const LARGEST = 0.24;
/** The least of a shelf that a plan's words need, and the room beside a box. */
const LEAST_NEED = 0.125;
const BESIDE = 0.017;

function shelfNumber({ verdict: { plan } }: ShelfBox): number {
	return SHELF_PRICES.filter((price) => plan.monthlyPriceUsd >= price).length;
}

function hasRoom({ boxes, needs }: Shelf, box: ShelfBox, need: number) {
	const taken = needs.reduce((sum, each) => sum + each, 0);
	return taken + need <= 1 && shelfNumber(box) === shelfNumber(boxes[0]);
}

/** Sets boxes on as few shelves as hold them, with a new one at each of the
 * prices above and wherever one is full. */
export function packShelves(boxes: readonly ShelfBox[]): Shelf[] {
	const shelves: Shelf[] = [];
	for (const box of boxes) {
		const need = Math.max(LEAST_NEED, box.side * LARGEST + BESIDE);
		const last = shelves.at(-1);
		if (last && hasRoom(last, box, need)) {
			last.boxes.push(box);
			last.needs.push(need);
		} else shelves.push({ boxes: [box], needs: [need] });
	}
	return shelves;
}

/** The most that a plan's place is widened past what it needs. */
const MOST_STRETCH = 1.35;

/** Each plan's part of its shelf's width. Between them they take all of it,
 * unless they are few, and then the shelf runs on empty. */
export function shelfPlaces({ needs }: Shelf): number[] {
	const all = needs.reduce((sum, need) => sum + need, 0);
	const stretch = Math.min(MOST_STRETCH, 1 / all);
	return needs.map((need) => need * stretch);
}

/** "Promo until Jan 3", for a box whose size a promotion raises. */
export function promotedUntil({ plan, families }: PlanVerdict): string | null {
	const [promotion] = usagePromotionsOn(plan, families);
	return promotion
		? `Promo until ${formatDay(promotion.endsOn).replace(/, \d+$/, "")}`
		: null;
}

/** Two boxes this much apart, or more, show what the price leaves out. */
const LEAST_TIMES = 1.5;

/** The most and the least that plans at one price hold. */
type Spread = { price: number; times: number; estimated: boolean };

function spreadOf(price: number, plans: readonly PlanVerdict[]): Spread {
	const bySize = [...plans].sort((a, b) => a.weeks - b.weeks);
	const [least, most] = [bySize[0], bySize[bySize.length - 1]];
	return {
		price,
		times: least.weeks > 0 ? most.weeks / least.weeks : 1,
		estimated: [least, most].some(({ basis }) => basis === "estimated"),
	};
}

function toTheDollar({ plan }: PlanVerdict): number {
	return Math.round(plan.monthlyPriceUsd);
}

/** What the shelves show: how far apart boxes at one price are. That is the
 * answer's price, or the one where they are furthest apart. */
export function shelfFinding(
	plans: readonly PlanVerdict[],
	answer: PlanVerdict | null,
): string {
	const spreads = [...Map.groupBy(plans, toTheDollar)]
		.map(([price, group]) => spreadOf(price, group))
		.filter(({ times }) => times >= LEAST_TIMES);
	const widest = Math.max(...spreads.map(({ times }) => times));
	const own = answer && toTheDollar(answer);
	const spread =
		spreads.find(({ price }) => price === own) ??
		spreads.find(({ times }) => times === widest);
	if (!spread) return "The price doesn't tell you the size of the box.";
	const { price, times, estimated } = spread;
	const many = Number(times.toFixed(times < 10 ? 1 : 0));
	return `At ${formatPrice(price)} a month, one box holds ${estimated ? "about " : ""}${many} times as much as another.`;
}
