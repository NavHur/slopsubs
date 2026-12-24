import { describe, expect, it } from "vite-plus/test";
import { frontierCodeFamily } from "./frontiercode-family.ts";

describe("a FrontierCode model name", () => {
	it("maps DeepSeek's 1214 build to the family Go serves", () => {
		expect(frontierCodeFamily("DeepSeek V4.1 Flash 1214")).toBe(
			"deepseek-v4-1-flash",
		);
	});
});
