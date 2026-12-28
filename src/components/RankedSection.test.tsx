// @vitest-environment happy-dom
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vite-plus/test";
import type { CostRow } from "#/domain/ranges";
import type { exportChartPng } from "#/lib/chart-export";
import { familyName } from "#/lib/families";
import { parseViewSearch } from "#/lib/view";
import { viewPlot } from "#/lib/viewPlotFixture";
import type { PinLink } from "./chart/pinLink";
import { testFrame } from "./chartFrameFixture";
import { ChartServicesContext } from "./chartServices";
import { RankedSection } from "./RankedSection";

const services = {
	LinkedPins: ({ children }: { children: (link: PinLink) => ReactNode }) =>
		children({ pinned: null, held: null, onChange: vi.fn<() => void>() }),
	exportChartPng: vi.fn<typeof exportChartPng>(),
};

/** The default page's ranked rows, API prices on, and the section's markup. */
function ranked() {
	const view = parseViewSearch({ api: true });
	const page = viewPlot(view);
	const plot = page.charts["ranked-cost"];
	if (plot.kind === "empty") throw new Error(plot.reason);
	const html = renderToStaticMarkup(
		<ChartServicesContext value={services}>
			<RankedSection plot={plot} frame={testFrame(page, view)} />
		</ChartServicesContext>,
	);
	return { rows: plot.drawn, html };
}

type Mark = "solid" | "half" | "hollow";

/** How each row's dots read, by the row's accessible name. */
function marksByRow(html: string): Map<string, Set<Mark>> {
	const document = new DOMParser().parseFromString(html, "text/html");
	const rows = document.querySelectorAll('svg[role="group"][aria-label]');
	return new Map(
		Array.from(rows, (row) => [
			row.getAttribute("aria-label") ?? "",
			new Set(
				Array.from(row.querySelectorAll('g[role="button"]'), (dot): Mark => {
					if (dot.querySelector("path[clip-path]")) return "half";
					const fill = dot
						.querySelector("path:last-of-type")
						?.getAttribute("fill");
					return fill === "var(--bg)" ? "hollow" : "solid";
				}),
			),
		]),
	);
}

/** What a row's dots should show: API hollow, an estimated cap half filled. */
function expectedMark({ pricing }: CostRow): Mark {
	if (pricing.kind === "api") return "hollow";
	return pricing.allowance.basis === "estimated" ? "half" : "solid";
}

function rowName({ family, pricing }: CostRow): string {
	if (pricing.kind === "api") return `${familyName(family)}, API`;
	const footing =
		pricing.allowance.basis === "estimated"
			? "Estimated cap"
			: "Published or measured cap";
	return `${familyName(family)}, ${pricing.plan.label}, ${footing}`;
}

describe("RankedSection", () => {
	it("draws API rows hollow, estimated caps half filled and the rest solid", () => {
		const { rows, html } = ranked();
		expect(new Set(rows.map(expectedMark))).toEqual(
			new Set(["hollow", "half", "solid"]),
		);
		const marks = marksByRow(html);
		expect(marks.size).toBe(rows.length);
		for (const row of rows) {
			expect(marks.get(rowName(row))).toEqual(new Set([expectedMark(row)]));
		}
	});

	it("keys each of the three marks", () => {
		const { html } = ranked();
		const doc = new DOMParser().parseFromString(html, "text/html");
		for (const [label, fill] of Object.entries({
			"Published or measured cap": "currentColor",
			"Estimated cap": "none",
			"API price": "var(--bg)",
		})) {
			const entry = Array.from(doc.querySelectorAll("span")).find(
				(el) => el.textContent.trim() === label && el.querySelector("svg"),
			);
			expect(entry?.querySelector("path[stroke]")?.getAttribute("fill")).toBe(
				fill,
			);
			expect(Boolean(entry?.querySelector("path[clip-path]"))).toBe(
				fill === "none",
			);
		}
	});
});
