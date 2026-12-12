import { Schema } from "effect";
import { describe, expect, it } from "vite-plus/test";
import { slopaPoint, SlopalyticsDataset } from "./catalog";

describe("the Slopalytics bundle", () => {
	const raw = {
		id: "claude-opus-5-5",
		family: "claude-opus-5-5",
		name: "Claude Opus 5.5",
		variant: "Claude Opus 5.5",
		lab: "anthropic",
		labName: "Anthropic",
		released: "2026-09-22",
		open: false,
		deprecated: false,
		effort: "max",
		effortLabel: "max",
		effortOrder: 60,
		inputPrice: 1,
		outputPrice: 5,
	};
	const decode = Schema.decodeUnknownSync(SlopalyticsDataset);

	it("keeps unpublished figures missing and rounds published numbers", () => {
		const {
			models: [model],
		} = decode({ models: [{ ...raw, cost: 0.0123456 }] });
		expect(slopaPoint(model)).toMatchObject({
			score: null,
			costPerTaskUsd: 0.01235,
			tokensPerTask: null,
		});
	});

	it("rejects a string masquerading as a task figure", () => {
		expect(() => decode({ models: [{ ...raw, tokens: "52" }] })).toThrow(
			Schema.SchemaError,
		);
	});
});
