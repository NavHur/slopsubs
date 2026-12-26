import { Schema } from "effect";
import { AA_EVAL_IDS, BENCHMARK_IDS, EFFORTS } from "./enums.ts";
import { sumOf } from "./sum.ts";
import { IsoDate, UtcTimestamp, UrlString } from "./wire-schemas.ts";

export const EffortSchema = Schema.Literals(EFFORTS);
export type Effort = typeof EffortSchema.Type;

export const FamilyIdSchema = Schema.NonEmptyString.pipe(
	Schema.brand("FamilyId"),
);
export type FamilyId = typeof FamilyIdSchema.Type;

export const PlanIdSchema = Schema.NonEmptyString.pipe(Schema.brand("PlanId"));
export type PlanId = typeof PlanIdSchema.Type;

/** The 0-100 range of a percentage. */
export const isPercent = Schema.isBetween({ minimum: 0, maximum: 100 });
const Percentage = Schema.Finite.check(isPercent);
const PositiveUsd = Schema.Finite.check(Schema.isGreaterThan(0));
const Usd = Schema.Finite.check(Schema.isGreaterThanOrEqualTo(0));

/** A model release: its name without the effort, and the date it came out. */
export const ReleaseSchema = Schema.Struct({
	name: Schema.NonEmptyString,
	released: IsoDate,
});
export type Release = typeof ReleaseSchema.Type;

/** One model at one reasoning effort, as one benchmark scored it. */
const BenchmarkPointSchema = Schema.Struct({
	id: Schema.String,
	family: FamilyIdSchema,
	name: Schema.String,
	lab: Schema.String,
	labName: Schema.String,
	deprecated: Schema.Boolean,
	effort: EffortSchema,
	effortLabel: Schema.String,
	effortOrder: Schema.Finite,
	score: Schema.NullOr(Schema.Finite),
	costPerTaskUsd: Schema.NullOr(Usd),
	tokensPerTask: Schema.NullOr(Schema.Finite),
	/** Wall-clock time to finish one task, where the benchmark measured it. */
	secondsPerTask: Schema.NullOr(Schema.Finite),
	inputPricePerMTokUsd: Schema.NullOr(Usd),
	outputPricePerMTokUsd: Schema.NullOr(Usd),
});
export type BenchmarkPoint = typeof BenchmarkPointSchema.Type;

/** The frontier families' size tier and chart colour, by family id. */
export const FrontierSchema = Schema.Record(
	Schema.String,
	Schema.Struct({
		tier: Schema.Literals(["Small", "Medium", "Large"]),
		color: Schema.String,
	}),
);
export type Frontier = typeof FrontierSchema.Type;

/** Artificial Analysis's Intelligence Index, as imported. */
export const BenchmarkDatasetSchema = Schema.Struct({
	fetchedAt: UtcTimestamp,
	source: Schema.String,
	frontier: FrontierSchema,
	models: Schema.mutable(Schema.Array(BenchmarkPointSchema)),
});
export type BenchmarkDataset = typeof BenchmarkDatasetSchema.Type;

/** One FrontierCode 2.0 result, keyed by Artificial Analysis family id. */
export const FrontierCodeRowSchema = Schema.Struct({
	family: FamilyIdSchema,
	effort: EffortSchema,
	score: Schema.Finite,
	costPerTaskUsd: Schema.NullOr(Usd),
	tokensPerTask: Schema.NullOr(Schema.Finite),
});
export type FrontierCodeRow = typeof FrontierCodeRowSchema.Type;

/** Cognition's FrontierCode 2.0 leaderboard, as imported. */
export const FrontierCodeDatasetSchema = Schema.Struct({
	fetchedAt: UtcTimestamp,
	source: Schema.String,
	rows: Schema.mutable(Schema.Array(FrontierCodeRowSchema)),
});
export type FrontierCodeDataset = typeof FrontierCodeDatasetSchema.Type;

/** One Artificial Analysis Intelligence Index eval result, by release slug. */
export const AaEvalRowSchema = Schema.Struct({
	family: FamilyIdSchema,
	effort: EffortSchema,
	eval: Schema.Literals(AA_EVAL_IDS),
	/** The release the figures belong to. Rows written before the import
	 * recorded releases lack it (docs/adr/0001). */
	release: Schema.optionalKey(ReleaseSchema),
	score: Schema.Finite,
	costPerTaskUsd: Schema.NullOr(Usd),
	tokensPerTask: Schema.NullOr(Schema.Finite),
	secondsPerTask: Schema.NullOr(Schema.Finite),
});
export type AaEvalRow = typeof AaEvalRowSchema.Type;

/** The nine Intelligence Index evals, as imported from the AA website. */
export const AaEvalsDatasetSchema = Schema.Struct({
	fetchedAt: UtcTimestamp,
	source: Schema.String,
	taskCounts: Schema.optionalKey(
		Schema.Record(
			Schema.Literals(AA_EVAL_IDS),
			Schema.optionalKey(Schema.Int.check(Schema.isGreaterThan(0))),
		),
	),
	evals: Schema.mutable(Schema.Array(Schema.Literals(AA_EVAL_IDS))),
	rows: Schema.mutable(Schema.Array(AaEvalRowSchema)),
});
export type AaEvalsDataset = typeof AaEvalsDatasetSchema.Type;

const LeaderboardSchema = Schema.Struct({
	fetchedAt: UtcTimestamp,
	models: Schema.mutable(Schema.Array(BenchmarkPointSchema)),
});
export type Leaderboard = typeof LeaderboardSchema.Type;

/** The models of benchmarks.json with their release dates, which the site's
 * copy leaves out. */
export const CatalogSchema = Schema.Struct({
	models: Schema.Array(
		Schema.Struct({
			...BenchmarkPointSchema.fields,
			released: ReleaseSchema.fields.released,
		}),
	),
});
export type CatalogPoint = (typeof CatalogSchema.Type)["models"][number];

/** What the site ships: each benchmark's points for the families on plans. */
export const ChartDataSchema = Schema.Struct({
	frontier: FrontierSchema,
	leaderboards: Schema.Record(
		Schema.Literals(BENCHMARK_IDS),
		LeaderboardSchema,
	),
});
export type ChartData = typeof ChartDataSchema.Type;

const FamilyBoostSchema = Schema.Struct({
	factor: Schema.Finite.check(Schema.isGreaterThan(1)),
	url: UrlString,
	note: Schema.String,
});
export type FamilyBoost = typeof FamilyBoostSchema.Type;

/**
 * A weekly cap estimated without usage samples: published by someone else, or
 * read off our own gauge by hand. Samples rescale it but keep its ratios
 * between models.
 */
const ReportedCapSchema = Schema.Struct({
	boostByFamily: Schema.optionalKey(
		Schema.Record(Schema.String, Schema.Unknown)
			.check(Schema.isPropertyNames(FamilyIdSchema))
			.pipe(Schema.decodeTo(Schema.Record(FamilyIdSchema, FamilyBoostSchema))),
	),
	/**
	 * API-equivalent spend on each model that fills the weekly cap once. Models
	 * differ: a model that fills the gauge faster gets fewer API dollars.
	 * Keys are checked first: a record drops keys its key schema rejects.
	 */
	weeklyCapApiUsdByFamily: Schema.Record(Schema.String, Schema.Unknown)
		.check(Schema.isPropertyNames(FamilyIdSchema))
		.pipe(Schema.decodeTo(Schema.Record(FamilyIdSchema, PositiveUsd))),
	by: Schema.String,
	url: UrlString,
	/** How the figure was reached, shown next to it. */
	basis: Schema.String,
});
export type ReportedCap = typeof ReportedCapSchema.Type;

/**
 * A vendor's own statement of how much API-priced usage each model gets per
 * month, for plans whose allowance differs by model.
 */
const PublishedAllowanceSchema = Schema.Struct({
	apiUsdPerMonthByFamily: Schema.Record(Schema.String, PositiveUsd),
	url: UrlString,
	basis: Schema.String,
});
export type PublishedAllowance = typeof PublishedAllowanceSchema.Type;

/** A limited-time offer a plan's value counts while it runs. */
const PromotionSchema = Schema.Struct({
	/** What the offer is, shown next to the plan's figures. */
	summary: Schema.String,
	endsOn: IsoDate,
	url: UrlString,
	/**
	 * How many times the family's regular cap the offer gives, for an offer the
	 * plan's cap figures leave out. Without it, the figures already count the
	 * offer.
	 */
	usageFactor: Schema.optionalKey(Schema.Finite.check(Schema.isGreaterThan(1))),
});
export type Promotion = typeof PromotionSchema.Type;

/**
 * How a plan's allowance works: a credit plan grants a fixed amount of usage a
 * month at the vendor's rates, in dollars or its own credits; a rate-window
 * plan caps usage per 5-hour window or week.
 */
export const AllowanceKind = Schema.Literals(["credit", "rate-window"]);

/** A flat-rate subscription usable for agentic coding. */
const PlanSchema = Schema.Struct({
	id: PlanIdSchema,
	vendor: Schema.String,
	lab: Schema.String,
	label: Schema.String,
	monthlyPriceUsd: PositiveUsd,
	harnesses: Schema.mutable(Schema.Array(Schema.String)).check(
		Schema.isMinLength(1),
	),
	families: Schema.mutable(Schema.Array(FamilyIdSchema)).check(
		Schema.isMinLength(1),
	),
	limits: Schema.String,
	allowanceKind: AllowanceKind,
	/** Pay-per-token credit bundled with the plan, usable from any harness. */
	includedApiCreditUsd: Usd,
	thirdPartyHarnessAllowed: Schema.Union([
		Schema.Boolean,
		Schema.Literal("unclear"),
	]),
	confidence: Schema.Literals(["primary", "secondary", "unverified"]),
	sourceUrl: UrlString,
	reportedCap: Schema.NullOr(ReportedCapSchema),
	publishedAllowance: Schema.NullOr(PublishedAllowanceSchema),
	/**
	 * Fraction of the weekly cap a family may use, where below the whole cap:
	 * Claude Max and Ultra give Fable "up to half your weekly limit". It limits
	 * the family's tasks a week, not its price, which comes from the family's
	 * own weekly cap.
	 */
	weeklyShareByFamily: Schema.Record(
		Schema.String,
		Schema.Finite.check(Schema.isGreaterThan(0), Schema.isLessThanOrEqualTo(1)),
	),
	/** Lowest effort the plan serves for a family, where above its minimum. */
	minEffortByFamily: Schema.optionalKey(
		Schema.Record(Schema.String, EffortSchema),
	),
	/** Highest effort the plan serves for a family, where below its maximum. */
	maxEffortByFamily: Schema.Record(Schema.String, EffortSchema),
	/** Promotions included in the plan's value, by family. */
	promotionByFamily: Schema.Record(Schema.String, PromotionSchema),
});
export type Plan = typeof PlanSchema.Type;
export const Plans = Schema.mutable(Schema.Array(PlanSchema));

/** Float error allowed between a sample's total and its per-model spend. */
const SPEND_TOLERANCE_USD = 1e-6;

/**
 * API-equivalent spend observed while a plan's weekly-cap gauge moved from
 * `startUsedPercent` to `endUsedPercent`, inside one weekly window.
 */
const LimitSampleSchema = Schema.Struct({
	plan: PlanIdSchema,
	from: UtcTimestamp,
	to: UtcTimestamp,
	startUsedPercent: Percentage,
	endUsedPercent: Percentage,
	apiUsd: Usd,
	apiUsdByFamily: Schema.Record(Schema.String, Usd),
	host: Schema.String,
}).check(
	Schema.makeFilter(
		(s) =>
			s.endUsedPercent > s.startUsedPercent ||
			"endUsedPercent must exceed startUsedPercent",
	),
	Schema.makeFilter(
		(s) =>
			Math.abs(s.apiUsd - sumOf(Object.values(s.apiUsdByFamily), (v) => v)) <
				SPEND_TOLERANCE_USD || "apiUsd must equal the sum of apiUsdByFamily",
	),
);
export type LimitSample = typeof LimitSampleSchema.Type;
export const LimitSamples = Schema.mutable(Schema.Array(LimitSampleSchema));
