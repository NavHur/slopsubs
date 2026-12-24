import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Effect, Schema } from "effect";
import { afterEach, beforeEach, describe, expect, it } from "vite-plus/test";
import { BenchmarkDatasetSchema } from "../src/domain/model.ts";
import { plan, reported } from "../src/domain/recommend-test-fixtures.ts";
import {
	type ClaudeMessage,
	type Mark,
	priceWindow,
	readClaudeMessages,
	requireRates,
} from "./claude-usage.ts";
import { TextFiles } from "./effects/files.ts";

function usage(input: number) {
	return { input_tokens: input, output_tokens: 0 };
}

type Line = {
	id: string;
	at: string;
	requestId?: string;
	requestRef?: string;
	input?: number;
};

/** One assistant line as Claude Code writes it. */
function assistantLine({ id, at, requestId, requestRef, input = 1 }: Line) {
	return JSON.stringify({
		type: "assistant",
		timestamp: at,
		requestId,
		requestRef,
		message: { id, model: "claude-opus-5-5", usage: usage(input) },
	});
}

function readMessages(dirs: string[]) {
	return Effect.runPromise(
		readClaudeMessages(dirs).pipe(Effect.provide(TextFiles.layer)),
	);
}

let root = "";

/** A fresh log directory for each test of the enclosing describe. */
function useLogDirectory() {
	beforeEach(async () => {
		root = await mkdtemp(join(tmpdir(), "claude-usage-"));
	});
	afterEach(() => rm(root, { recursive: true, force: true }));
}

async function write(path: string, lines: string[]) {
	await mkdir(join(root, path, ".."), { recursive: true });
	await writeFile(join(root, path), lines.join("\n"));
}

describe("readClaudeMessages", () => {
	useLogDirectory();

	it("reads assistant messages from .jsonl files in nested directories", async () => {
		await write("a/session.jsonl", [
			JSON.stringify({ type: "user", timestamp: "2026-10-01T00:00:00Z" }),
			assistantLine({ id: "m1", at: "2026-10-01T00:00:00Z", input: 7 }),
			"",
		]);
		await write("a/b/c/other.jsonl", [
			assistantLine({ id: "m2", at: "2026-10-02T00:00:00Z" }),
		]);
		await write("a/notes.txt", [
			assistantLine({ id: "m3", at: "2026-10-03T00:00:00Z" }),
		]);
		const messages = await readMessages([join(root, "a")]);
		expect(messages).toHaveLength(2);
		expect(messages).toContainEqual({
			at: Date.parse("2026-10-01T00:00:00Z"),
			model: "claude-opus-5-5",
			usage: usage(7),
		});
	});

	it("skips assistant lines that do not carry usage", async () => {
		await write("s.jsonl", [
			JSON.stringify({
				type: "assistant",
				timestamp: "2026-10-01T00:00:00Z",
				message: { id: "m1", model: "claude-opus-5-5" },
			}),
		]);
		expect(await readMessages([root])).toEqual([]);
	});

	it("throws on an assistant line that is not JSON", async () => {
		await write("s.jsonl", ['{"type":"assistant",']);
		await expect(readMessages([root])).rejects.toMatchObject({
			_tag: "InvalidJsonFile",
			path: `${join(root, "s.jsonl")}:1`,
		});
	});
});

describe("readClaudeMessages on bad or repeated lines", () => {
	useLogDirectory();

	it("rejects a malformed cache counter instead of using it to price the message", async () => {
		await write("s.jsonl", [
			'{"type":"assistant","timestamp":"2026-10-01T00:00:00Z","message":{"id":"m1","model":"claude-opus-5-5","usage":{"input_tokens":5,"output_tokens":1,"cache_read_input_tokens":"100"}}}',
		]);
		await expect(readMessages([root])).rejects.toMatchObject({
			_tag: "InvalidJsonFile",
		});
	});

	it("keeps one message per id and request, the last one read", async () => {
		const at = "2026-10-01T00:00:00Z";
		await write("one/s.jsonl", [
			assistantLine({ id: "m1", at, requestId: "r1", input: 1 }),
			assistantLine({ id: "m1", at, requestId: "r1", input: 2 }),
			assistantLine({ id: "m1", at, requestId: "r2", input: 3 }),
		]);
		await write("two/s.jsonl", [
			assistantLine({ id: "m1", at, requestRef: "r2", input: 4 }),
			assistantLine({ id: "m2", at, input: 5 }),
			assistantLine({ id: "m2", at, input: 6 }),
		]);
		const messages = await readMessages([join(root, "one"), join(root, "two")]);
		expect(messages.map((m) => m.usage.input_tokens)).toEqual([2, 4, 6]);
	});

	it("prefers requestRef over requestId as the request key", async () => {
		const at = "2026-10-01T00:00:00Z";
		await write("s.jsonl", [
			assistantLine({ id: "m1", at, requestId: "r1", requestRef: "x" }),
			assistantLine({ id: "m1", at, requestId: "r1", requestRef: "y" }),
		]);
		expect(await readMessages([root])).toHaveLength(2);
	});
});

/** A catalog entry with these list prices. */
function catalogModel(family: string, input: number, output: number) {
	return {
		id: family,
		family,
		name: family,
		lab: "anthropic",
		labName: "Anthropic",
		deprecated: false,
		effort: "default",
		effortLabel: "Default",
		effortOrder: 0,
		score: null,
		costPerTaskUsd: null,
		tokensPerTask: null,
		secondsPerTask: null,
		inputPricePerMTokUsd: input,
		outputPricePerMTokUsd: output,
	};
}

const {
	models: [opus, sonnet],
} = Schema.decodeUnknownSync(BenchmarkDatasetSchema)({
	fetchedAt: "2026-10-01T00:00:00Z",
	source: "https://example.com/models",
	frontier: {},
	models: [
		catalogModel("claude-opus-5-5", 5, 25),
		catalogModel("claude-sonnet-5-5", 3, 15),
	],
});

const start: Mark = {
	at: "2026-10-01T00:00:00Z",
	plan: "claude-max-20x",
	usedPercent: 10,
	resetsAt: "2026-10-05T00:00:00Z",
	host: "devbox",
};
const end: Mark = { ...start, at: "2026-10-02T00:00:00Z", usedPercent: 30 };

function message(at: string, model: string, input: number): ClaudeMessage {
	return {
		at: Date.parse(at),
		model,
		usage: usage(input),
	};
}

describe("priceWindow", () => {
	it("sums API spend by family for messages inside the window", () => {
		const unpriced = new Set<string>();
		const sample = priceWindow(
			[start, end],
			[
				message("2026-09-30T23:59:59Z", "claude-opus-5-5", 1_000_000),
				message("2026-10-01T00:00:00Z", "claude-opus-5-5-20261001", 1_000_000),
				message("2026-10-01T12:00:00Z", "claude-opus-5-5", 2_000_000),
				message("2026-10-01T13:00:00Z", "claude-sonnet-5-5", 1_000_000),
				message("2026-10-02T00:00:00Z", "claude-opus-5-5", 1_000_000),
			],
			[opus, sonnet],
			unpriced,
		);
		expect(sample).toEqual({
			plan: "claude-max-20x",
			from: start.at,
			to: end.at,
			startUsedPercent: 10,
			endUsedPercent: 30,
			apiUsd: 18,
			apiUsdByFamily: { "claude-opus-5-5": 15, "claude-sonnet-5-5": 3 },
			host: "devbox",
		});
		expect(unpriced.size).toBe(0);
	});

	it("collects models it cannot price and leaves them out", () => {
		const unpriced = new Set<string>();
		const sample = priceWindow(
			[start, end],
			[
				message("2026-10-01T12:00:00Z", "mystery-model", 1_000_000),
				message("2026-10-01T12:00:00Z", "claude-opus-5-5", 1_000_000),
			],
			[opus],
			unpriced,
		);
		expect(sample.apiUsd).toBe(5);
		expect(sample.apiUsdByFamily).toEqual({ "claude-opus-5-5": 5 });
		expect([...unpriced]).toEqual(["mystery-model"]);
	});
});

describe("requireRates", () => {
	const rated = plan("claude-max-20x", {
		reportedCap: reported({ "claude-opus-5-5": 3421 }),
	});
	function spending(apiUsdByFamily: Record<string, number>) {
		return {
			plan: rated.id,
			from: start.at,
			to: end.at,
			startUsedPercent: 10,
			endUsedPercent: 30,
			apiUsd: 3,
			apiUsdByFamily,
			host: "devbox",
		};
	}

	it("names the plan, window and model that has no reported rate", () => {
		const samples = [spending({ "claude-sonnet-5-5": 3 })];
		expect(() => Effect.runSync(requireRates(samples, [rated]))).toThrow(
			/claude-max-20x sample 2026-10-01.*claude-sonnet-5-5/,
		);
	});

	it("names the plan and window of a sample for no shipped plan", () => {
		const samples = [{ ...spending({}), plan: plan("claude-max-2x", {}).id }];
		expect(() => Effect.runSync(requireRates(samples, [rated]))).toThrow(
			/claude-max-2x sample 2026-10-01.*no shipped plan/,
		);
	});

	it("passes rated spend and unrated models that spent nothing", () => {
		const samples = [
			spending({ "claude-opus-5-5": 3, "claude-sonnet-5-5": 0 }),
		];
		expect(() => Effect.runSync(requireRates(samples, [rated]))).not.toThrow();
	});
});

describe("priceWindow failures", () => {
	it("rethrows errors other than a missing price", () => {
		const messages: ClaudeMessage[] = [
			{
				at: Date.parse("2026-10-01T12:00:00Z"),
				model: "claude-opus-5-5",
				get usage(): ClaudeMessage["usage"] {
					throw new TypeError("No usage");
				},
			},
		];
		expect(() =>
			priceWindow([start, end], messages, [opus], new Set()),
		).toThrow(TypeError);
	});
});
