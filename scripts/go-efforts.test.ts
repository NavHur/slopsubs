import { Schema } from "effect";
import { describe, expect, it } from "vite-plus/test";
import plans from "../src/data/plans.json" with { type: "json" };
import { Plans } from "../src/domain/model.ts";
import { planValue } from "../src/domain/value.ts";

const decoded = Schema.decodeUnknownSync(Plans)(plans);

describe.each(["opencode-go", "opencode-go-plus"])("%s", (id) => {
	it.each([
		["kimi-k3", "low", false],
		["kimi-k3", "high", false],
		["kimi-k3", "max", true],
		["deepseek-v4-pro", "none", false],
		["deepseek-v4-pro", "high", true],
		["deepseek-v4-pro", "max", true],
	] as const)("serving %s at %s effort is %s", (family, effort, served) => {
		const plan = decoded.find((p) => p.id === id);
		const covered = plan?.families.find((f) => f === family);
		if (!plan || !covered) throw new Error(`${id} has no ${family}`);
		expect(planValue(plan, []).serves(covered, effort)).toBe(served);
	});
});
