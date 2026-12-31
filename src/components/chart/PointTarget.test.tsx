// @vitest-environment happy-dom
import { cleanup, render } from "@testing-library/react";
import { afterEach, expect, it } from "vite-plus/test";
import { PlottedPoints } from "./nearestArea";
import { PointTarget } from "./PointTarget";
import { pressArea } from "./pressAreaFixtures";

afterEach(cleanup);

it("keeps an area for a point drawn between two others a tenth away", () => {
	const spots = [99.89, 100, 100.11].map((x, index) => ({
		id: String(index),
		x,
		y: 50,
	}));
	const { container } = render(
		<svg aria-hidden="true">
			<PlottedPoints value={spots}>
				<PointTarget {...spots[1]} />
			</PlottedPoints>
		</svg>,
	);
	const target = container.querySelector<HTMLElement>("svg");
	if (!target) throw new Error("Missing target");
	const xs = pressArea(target).corners.map((corner) => corner.x);
	// A press at 100.02 is nearest the middle point.
	expect(Math.min(...xs)).toBeLessThan(100.02);
	expect(Math.max(...xs)).toBeGreaterThan(100.02);
});
