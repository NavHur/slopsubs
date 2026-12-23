import { describe, expect, it } from "vite-plus/test";
import { rovingTarget } from "./rovingFocus";

/** Two lines of points, drawn where the keys say: "a1" at x 1 on line a. */
const lines = [
	["a0", "a1", "a2"],
	["b0", "b5"],
];
function centerOf(key: string) {
	return {
		x: Number(key.slice(1)),
		y: key.startsWith("a") ? 0 : 1,
	};
}
function press(from: string, key: string) {
	return rovingTarget(lines, from, key, centerOf);
}

describe("rovingTarget", () => {
	it("steps along a line and stops at its ends", () => {
		expect(press("a0", "ArrowRight")).toBe("a1");
		expect(press("a2", "ArrowRight")).toBe("a2");
		expect(press("a0", "ArrowLeft")).toBe("a0");
		expect(press("a1", "Home")).toBe("a0");
		expect(press("a1", "End")).toBe("a2");
	});

	it("moves to the nearest point on the neighbouring line", () => {
		expect(press("a2", "ArrowDown")).toBe("b0");
		expect(press("b5", "ArrowUp")).toBe("a2");
		expect(press("b0", "ArrowDown")).toBe("b0");
	});

	it("steps Up and Down along a group of one line", () => {
		const tags = [["x", "y", "z"]];
		expect(rovingTarget(tags, "y", "ArrowUp", () => undefined)).toBe("x");
		expect(rovingTarget(tags, "y", "ArrowDown", () => undefined)).toBe("z");
	});

	it("leaves other keys alone", () => {
		expect(press("a0", "Enter")).toBeNull();
		expect(press("a0", "Tab")).toBeNull();
	});
});
