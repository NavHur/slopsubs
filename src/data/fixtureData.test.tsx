import { expect, it } from "vite-plus/test";
import { frontier, leaderboards, plans } from "#/data";
import aliasedPlans from "#/data/plans.json";
import relativeChart from "../data/chart-benchmarks.json";
import fixtureChart from "./fixture/chart-benchmarks.json";
import fixturePlans from "./fixture/plans.json";

// This project must never fall back to the shipped data (docs/adr/0002).
it("serves the frozen fixture to component tests", () => {
	expect(plans).toEqual(fixturePlans);
	expect({ frontier, leaderboards }).toMatchObject({
		frontier: fixtureChart.frontier,
		leaderboards: fixtureChart.leaderboards,
	});
	expect(aliasedPlans).toEqual(fixturePlans);
	expect(relativeChart).toEqual(fixtureChart);
});
