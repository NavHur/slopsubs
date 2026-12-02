import { Effect } from "effect";
import { describe, expect, it } from "vite-plus/test";
import {
	joinAaSites as joinAaSitesEffect,
	readAaSite as readAaSiteEffect,
} from "./aa-site";

const joinAaSites = (...args: Parameters<typeof joinAaSitesEffect>) =>
	Effect.runSync(joinAaSitesEffect(...args));
const readAaSite = (...args: Parameters<typeof readAaSiteEffect>) =>
	Effect.runSync(readAaSiteEffect(...args));

/** A model id in the payload's 36-character uuid form. */
const uuidOf = (index: number) =>
	`${String(index).padStart(8, "0")}-0000-0000-0000-000000000000`;

type Fixture = {
	slug: string;
	/** Task cost in USD; omitted means AA has no cost for the model. */
	cost?: number;
	/** No score and no prices, as AA lists a model it has not run. */
	unlisted?: boolean;
	selected?: boolean;
	outputPrice?: number;
	/** AA's release, the catalog's family; the slug when omitted. */
	release?: string;
	/** AA's effort slug; null for a reasoning model AA names none for. */
	effort?: string | null;
	isReasoning?: boolean;
};

/** AA's effort field: null for a model AA names no effort for. */
const effortField = (slug: string | null) => (slug === null ? null : { slug });

/** One model record as the flight payload lays it out, creator nested. */
function modelRecord(
	{
		slug,
		cost,
		unlisted = false,
		selected = false,
		outputPrice = 0.362,
		release = slug,
		effort = "high",
		isReasoning = true,
	}: Fixture,
	index: number,
) {
	return {
		id: uuidOf(index),
		slug,
		name: `${slug} (High)`,
		releaseDate: "2026-10-23",
		chartDefaultSelected: selected,
		release: { id: uuidOf(500 + index), slug: release },
		effort: effortField(effort),
		isReasoning,
		creator: {
			id: uuidOf(900 + index),
			slug: "lab",
			name: 'Lab "{x}',
			logo: "/img/lab.svg",
		},
		intelligenceIndex: unlisted ? null : 30,
		price1mInputTokens: unlisted ? null : 0.181,
		price1mOutputTokens: unlisted ? null : outputPrice,
		intelligenceIndexTimePerTask: cost === undefined ? null : 412.345,
		intelligenceIndexCostPerTask:
			cost === undefined ? null : { cost: { total: cost }, evaluations: [] },
		intelligenceIndexOutputTokensPerTask:
			cost === undefined ? null : { output: 91113.8, answer: 1 },
	};
}

const flightOf = (models: Fixture[]) =>
	`0:${JSON.stringify({ models: models.map(modelRecord) })}`;

describe("readAaSite", () => {
	it("reads a model's score, prices, release date and creator", () => {
		const { models } = readAaSite(flightOf([{ slug: "mimo-v2-5", cost: 1 }]));
		expect(models).toEqual([
			{
				slug: "mimo-v2-5",
				name: "mimo-v2-5 (High)",
				release: "mimo-v2-5",
				effort: "high",
				releaseDate: "2026-10-23",
				creator: { slug: "lab", name: 'Lab "{x}' },
				intelligenceIndex: 30,
				price1mInputTokens: 0.181,
				price1mOutputTokens: 0.362,
			},
		]);
	});

	it("rounds away binary-float artifacts in AA's prices", () => {
		const { models } = readAaSite(
			flightOf([
				{ slug: "deepseek-v3-1", cost: 1, outputPrice: 1.5899999999999999 },
			]),
		);
		expect(models[0]?.price1mOutputTokens).toBe(1.59);
	});

	it("lists an unscored, unpriced model with null figures", () => {
		const { models } = readAaSite(
			flightOf([{ slug: "granite-4-2-3b", unlisted: true }]),
		);
		expect(models[0]).toMatchObject({
			intelligenceIndex: null,
			price1mInputTokens: null,
			price1mOutputTokens: null,
		});
	});

	it("reads a model's cost, tokens and time per task", () => {
		const { costs } = readAaSite(
			flightOf([{ slug: "glm-5-3-flash", cost: 0.583310344 }]),
		);
		expect(costs.get("glm-5-3-flash")).toEqual({
			costPerTaskUsd: 0.58331,
			tokensPerTask: 91114,
			secondsPerTask: 412.3,
		});
	});

	it("leaves out an uncosted model instead of taking its neighbour's cost", () => {
		const { costs } = readAaSite(
			flightOf([
				{ slug: "muse-spark-1-3-xhigh" },
				{ slug: "kimi-k3-low", cost: 2.37 },
			]),
		);
		expect(costs.has("muse-spark-1-3-xhigh")).toBe(false);
		expect(costs.get("kimi-k3-low")?.costPerTaskUsd).toBe(2.37);
	});

	it("does not read a nested creator as a model", () => {
		const { models } = readAaSite(flightOf([{ slug: "alpha", cost: 1 }]));
		expect(models.map((model) => model.slug)).toEqual(["alpha"]);
	});

	it("stops on a page that lists a model twice", () => {
		expect(() =>
			readAaSite(flightOf([{ slug: "alpha" }, { slug: "alpha" }])),
		).toThrow(/alpha twice/);
	});

	it("reads a page whose every model is in AA's default chart selection", () => {
		// /models/step-5 on 2026-12-01: Step 5, Kimi K3.1 Pro and MiMo-V2.6-Pro
		// joined the selection, so their pages embed nothing else.
		const { models } = readAaSite(
			flightOf([
				{ slug: "step-5", cost: 2.53, selected: true },
				{ slug: "kimi-k3-1-pro", cost: 1, selected: true },
			]),
		);
		expect(models.map((model) => model.slug)).toEqual([
			"step-5",
			"kimi-k3-1-pro",
		]);
	});

	it("files a model under its release and the catalog's effort", () => {
		const { models } = readAaSite(
			flightOf([
				{ slug: "step-5", effort: null },
				{ slug: "step-5-preview", release: "step-5-preview", effort: null },
				{ slug: "gpt-oss-120b-low", release: "gpt-oss-120b", effort: "low" },
				{
					slug: "hy3-non-reasoning",
					release: "hy3",
					effort: null,
					isReasoning: false,
				},
			]),
		);
		expect(
			models.map(({ slug, release, effort }) => [slug, release, effort]),
		).toEqual([
			["step-5", "step-5", "default"],
			["step-5-preview", "step-5-preview", "default"],
			["gpt-oss-120b-low", "gpt-oss-120b", "low"],
			["hy3-non-reasoning", "hy3", "none"],
		]);
	});
});

describe("joinAaSites", () => {
	const page = (models: Fixture[]) => readAaSite(flightOf(models));

	it("lists each model any page embeds once, with its cost", () => {
		const joined = joinAaSites([
			page([{ slug: "alpha", cost: 1 }, { slug: "beta" }]),
			page([{ slug: "beta" }, { slug: "gamma", cost: 2 }]),
		]);
		expect(joined.models.map((model) => model.slug)).toEqual([
			"alpha",
			"beta",
			"gamma",
		]);
		expect([...joined.costs.keys()]).toEqual(["alpha", "gamma"]);
	});

	it("stops when two pages read one model differently", () => {
		expect(() =>
			joinAaSites([
				page([{ slug: "alpha", outputPrice: 1 }]),
				page([{ slug: "alpha", outputPrice: 2 }]),
			]),
		).toThrow(/disagree on alpha/);
	});
});
