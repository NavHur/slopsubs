import { describe, expect, it } from "vite-plus/test";
import {
	big,
	max,
	opus,
	point,
	POINTS,
	pro,
	ranked,
	recommend,
	small,
} from "#/domain/recommend-test-fixtures";
import { familyId } from "#/domain/test-ids";
import { type FitSearch, fitInputs, fitWorkload } from "./fit";
import { BENCHMARK } from "./headlineFixtures";
import {
	formatShare,
	perTokenCost,
	perTokenEdge,
	unpricedReason,
} from "./weekCopy";

/** A week of Opus with these plans to choose from, and what the page says of
 * the week at which the cheaper side changes. */
function weekOf(fit: FitSearch, plans = [pro, max]) {
	const inputs = fitInputs({ among: [opus], ...fit });
	const result = ranked(recommend(plans, fitWorkload(inputs)));
	return { result, edge: perTokenEdge(result, inputs, BENCHMARK) };
}

// Opus costs $2 a task here. The small plan pays off from $2.31 a week and runs
// out at $6; the big one pays off from $9.23.
const LADDER = [small, big];

/** That many tasks a week, with those two plans to choose from. */
function counted(amount: number) {
	return weekOf({ unit: "tasks", amount }, LADDER);
}

/** Whether a plan holds that week for no more than paying per token. */
function planWinsAt(amount: number) {
	const { result } = counted(amount);
	return result.fits.length > 0 && !result.apiCheaper;
}

/** The week at which the page says the cheaper side changes. */
function crossing(amount: number) {
	const { breakEvenScale } = counted(amount).result;
	if (breakEvenScale === null) throw new Error("no crossing");
	return breakEvenScale * amount;
}

describe("the quoted crossing", () => {
	it.each([
		["a light week, to where the first plan pays off", 1, 1.15],
		["a week the small plan holds, from there", 2.5, 1.15],
		["a week too big for it, to where the big plan does", 4, 4.62],
		["a week the big plan holds, from there", 20, 4.62],
	])("is the nearest one: %s", (_, amount, expected) => {
		expect(crossing(amount)).toBeCloseTo(expected, 2);
	});

	it.each([1, 2.5, 4, 20])(
		"is where the cheaper side changes, and nowhere before it: %s tasks",
		(amount) => {
			const now = planWinsAt(amount);
			const at = crossing(amount);
			const before = [0, 0.1, 0.5, 0.9].map((part) =>
				planWinsAt(amount + (at - amount) * part),
			);
			expect(before).toEqual(before.map(() => now));
			expect(planWinsAt(at * (now ? 0.999 : 1.001))).toBe(!now);
		},
	);

	it("is said of a plan above the week, or of a smaller week", () => {
		expect([1, 4, 20].map((amount) => counted(amount).edge)).toEqual([
			"A plan starts to pay off above 1.2 Intelligence Index tasks a week",
			"The next plan starts to pay off above 4.6 Intelligence Index tasks a week",
			"The cheaper way only for a week of 4.6 Intelligence Index tasks or less",
		]);
	});

	it("isn't said when no plan holds the week", () => {
		expect(weekOf({ amount: 5000 }).edge).toBeNull();
	});
});

function advisedIn(edge: string | null) {
	return Number(/week of \$?(\d+(?:\.\d+)?)/.exec(edge ?? "")?.[1]);
}

describe("the advised week", () => {
	it.each([
		["dollars", { amount: 200 }, [pro, max]],
		["tasks", { unit: "tasks", amount: 20 }, LADDER],
		[
			"a tie that prints exactly",
			{ amount: 200 },
			[{ ...pro, monthlyPriceUsd: 52 }],
		],
	] as const)("is cheaper paid per token: %s", (_, fit, plans) => {
		const amount = advisedIn(weekOf(fit, [...plans]).edge);
		expect(amount).toBeGreaterThan(0);
		expect(weekOf({ ...fit, amount }, [...plans]).result.apiCheaper).toBe(true);
	});
});

/** What a week costs per token, as printed beside a plan of some price that
 * holds it. */
function costBesidePlan(apiUsdPerMonth: number, monthlyPriceUsd: number) {
	const { result } = weekOf({ amount: 1 }, [pro]);
	const [fit] = result.fits;
	const plan = { ...fit.plan, monthlyPriceUsd };
	return perTokenCost({ ...result, apiUsdPerMonth, fits: [{ ...fit, plan }] });
}

describe("what the week costs per token", () => {
	it.each([
		[199.55, 199.99, "$199.55"],
		[199.986, 199.99, "$199.986"],
		[19.996, 20, "$19.996"],
		[150.4, 199.99, "$150"],
		[200.4, 199.99, "$200"],
	])("prints $%s on its side of a $%s plan", (cost, price, printed) => {
		expect(costBesidePlan(cost, price)).toBe(printed);
	});

	it.each([
		[199.55, 199.7, "$199.55"],
		[199.33, 199.2, "$199.33"],
		[199.55, 250.5, "$200"],
		[199.334, 199.33, "$199.334"],
		[1199.33004, 1199.33, "$1,199.33004"],
	])("prints $%s on its side of a $%s budget", (cost, budget, printed) => {
		const { result } = weekOf({ amount: 5000, budget });
		expect(perTokenCost({ ...result, apiUsdPerMonth: cost })).toBe(printed);
	});

	it("is printed as any cost when no plan holds the week", () => {
		expect(perTokenCost(weekOf({ amount: 5000 }).result)).toBe("$21,667");
	});

	it("is what the benchmark's run without reasoning cost, with it off", () => {
		const inputs = fitInputs({
			among: [opus],
			unit: "tasks",
			amount: 10,
			effort: "none",
		});
		const off = { ...point(opus, 0.5), effort: "none" as const };
		const result = recommend([pro], fitWorkload(inputs), [...POINTS, off]);
		// Ten tasks a week at $0.50, over 52/12 weeks a month.
		expect(ranked(result).apiUsdPerMonth).toBeCloseTo(21.67, 2);
	});
});

describe("formatShare", () => {
	it("never calls a partial share 0% or 100%", () => {
		expect(formatShare(49.75 / 50)).toBe(">99%");
		expect(formatShare(0.25 / 50)).toBe("1%");
		expect(formatShare(0.0008)).toBe("<1%");
		expect(formatShare(1)).toBe("100%");
		expect(formatShare(0)).toBe("0%");
		expect(formatShare(0.4)).toBe("40%");
	});
});

it("names every model without a cost, apart by what it lacks", () => {
	const families = ["a", "b", "c", "d"].map((id, i) => ({
		family: familyId(id),
		lacks: i < 2 ? ("effort" as const) : ("cost" as const),
	}));
	const week = {
		kind: "unpriced" as const,
		families,
		priced: [],
		workingEfforts: [],
	};
	expect(unpricedReason(week, { effort: "high" }, "Index")).toContain(
		"Index has no high-effort cost for a and b, and no cost for c and d.",
	);
});
