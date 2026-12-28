import * as Effect from "effect/Effect";
import { createElement, Fragment, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { DEFAULT_HEIGHT } from "#/components/chart/geometry";
import { SITE_FONT, SITE_FONT_URL } from "#/lib/webFont";
import { ChartExportError } from "./chart-export";
import { cachedFontDataUrl, FontAssets } from "./export-font";
import { type Box, rasterize, type Rendered, type TextRun } from "./rasterize";
import { requireInstance } from "./requireValue";
import { type Span, textLines } from "./textLines";

/** The chart lays out at this size for export, whatever the screen size, so
 * phones export the wide desktop layout too, not their compact one. A chart
 * that fills its box gets the default height, stable whether or not the host
 * fills the screen; one sized by its content keeps its own height. */
const CHART_SIZE = { width: 1200, height: DEFAULT_HEIGHT };
const TITLE_FONT = `900 20px "${SITE_FONT}", sans-serif`;
/** One line of the header: the 20px title and a single-row legend both sit
 * level in it. A wrapped legend makes the header taller. */
const HEADER_ROW_PX = 24;
/** Space between the header and the chart. */
const HEADER_GAP_PX = 16;
/** Frames to wait for the offscreen chart to measure itself and re-render. */
const MAX_LAYOUT_FRAMES = 20;
/** How long the PNG's blob URL outlives the download click. Safari cancels a
 * download whose URL is revoked in the same task, and FileSaver.js waits this
 * long for slow starts. */
const DOWNLOAD_URL_LIFETIME_MS = 40_000;

/** Styles that come from CSS classes and must be inlined, since an SVG
 * drawn as an image sees none of the page's stylesheets. */
const INLINED_STYLES = [
	"fill",
	"stroke",
	"stroke-width",
	"stroke-dasharray",
	"stroke-linecap",
	"opacity",
	"font-family",
	"font-size",
	"font-weight",
	"font-stretch",
	"font-variant-numeric",
] as const;

/**
 * Renders `chart` offscreen and downloads it as a PNG titled `title`, with
 * `legend` right-aligned beside the title, wrapping onto more rows when it
 * would not fit: a downloaded image has no page around it to explain the
 * chart's lines. The chart's root marks its laid-out width with `data-chart-width`.
 */
export const downloadChartPng = Effect.fnUntraced(function* ({
	chart,
	legend,
	title,
	fileName,
	height = "fill",
}: {
	chart: ReactNode;
	legend: ReactNode;
	title: string;
	fileName: string;
	/** Whether the chart fills a box of the default height or sizes itself. */
	height?: "fill" | "content";
}) {
	const [rendered, fontCss] = yield* Effect.all(
		[renderOffscreen({ chart, legend, title, height }), embeddedFontCss()],
		{ concurrency: "unbounded" },
	);
	const blob = yield* rasterize(rendered, CHART_SIZE.width, fontCss);
	const url = URL.createObjectURL(blob);
	const link = document.createElement("a");
	link.href = url;
	link.download = fileName;
	link.click();
	setTimeout(() => URL.revokeObjectURL(url), DOWNLOAD_URL_LIFETIME_MS);
});

/** The title on the left and the legend on the right, which wraps within the
 * width the title leaves instead of running over it. */
function headerRow(title: string, legend: ReactNode): ReactNode {
	return createElement(
		"div",
		{
			className: "flex items-start justify-between gap-6",
			style: { paddingBottom: HEADER_GAP_PX },
		},
		createElement(
			"p",
			{
				className: "shrink-0 whitespace-nowrap",
				style: { font: TITLE_FONT, lineHeight: `${HEADER_ROW_PX}px` },
			},
			title,
		),
		createElement(
			"div",
			{
				className: "flex min-w-0 items-center",
				style: { minHeight: HEADER_ROW_PX },
			},
			legend,
		),
	);
}

function renderOffscreen({
	chart,
	legend,
	title,
	height,
}: {
	chart: ReactNode;
	legend: ReactNode;
	title: string;
	height: "fill" | "content";
}) {
	return Effect.acquireUseRelease(
		Effect.sync(createHost),
		({ host, root }) =>
			Effect.gen(function* () {
				root.render(
					createElement(
						Fragment,
						null,
						headerRow(title, legend),
						createElement(
							"div",
							{
								className: "flex flex-col",
								style:
									height === "fill" ? { height: CHART_SIZE.height } : undefined,
							},
							chart,
						),
					),
				);
				yield* waitForLayout(host);
				return readRendered(host);
			}),
		({ host, root }) =>
			Effect.sync(() => {
				root.unmount();
				host.remove();
			}),
	);
}

function createHost() {
	const host = document.createElement("div");
	host.inert = true;
	host.setAttribute("aria-hidden", "true");
	// An image holds no links, and nothing that only a screen reader says.
	// Nor does it make room for a finger, whatever screen it is made on.
	host.className =
		"paper flex flex-col [&_.sr-only]:hidden [&_a]:hidden [&_[data-model-legend]_button]:min-h-9";
	Object.assign(host.style, {
		position: "fixed",
		top: "0",
		left: "-100000px",
		width: `${CHART_SIZE.width}px`,
	});
	document.body.append(host);
	return { host, root: createRoot(host) };
}

function readRendered(host: HTMLElement): Rendered {
	const origin = host.getBoundingClientRect();
	return {
		height: origin.height,
		layers: outerSvgs(host).map((svg) =>
			Object.assign(boxIn(svg.getBoundingClientRect(), origin), {
				svg: serializeWithStyles(svg),
			}),
		),
		texts: htmlTexts(host, origin),
		background: getComputedStyle(host).backgroundColor,
	};
}

const nextFrame = Effect.callback<void>((resume) => {
	const frame = requestAnimationFrame(() => resume(Effect.void));
	return Effect.sync(() => cancelAnimationFrame(frame));
});

const waitForLayout = Effect.fnUntraced(function* (host: HTMLElement) {
	for (let frame = 0; frame < MAX_LAYOUT_FRAMES; frame++) {
		yield* nextFrame;
		const laidOut = `[data-chart-width="${CHART_SIZE.width}"]`;
		if (host.querySelector(laidOut)) return undefined;
	}
	return yield* new ChartExportError({
		message: "The chart never laid out at its export size",
	});
});

function boxIn(rect: DOMRect, origin: DOMRect): Box {
	return {
		x: rect.left - origin.left,
		y: rect.top - origin.top,
		width: rect.width,
		height: rect.height,
	};
}

/** The chart's SVG plus any drawn beside it, like the legend's swatches. */
function outerSvgs(host: HTMLElement): SVGSVGElement[] {
	return [...host.querySelectorAll("svg")].filter(
		(svg) => !svg.parentElement?.closest("svg"),
	);
}

/** One text node's lines as drawn; none for blank text or text in an SVG. */
function textRuns(node: Node, origin: DOMRect, range: Range): TextRun[] {
	const parent = node.parentElement;
	if (!parent || !(node instanceof Text) || parent.closest("svg")) return [];
	const { fontWeight, fontSize, fontFamily, color } = getComputedStyle(parent);
	const font = `${fontWeight} ${fontSize} ${fontFamily}`;
	function boxOf({ start, end }: Span) {
		range.setStart(node, start);
		range.setEnd(node, end);
		return range.getBoundingClientRect();
	}
	return textLines(node.data, boxOf).map((span) =>
		Object.assign(boxIn(boxOf(span), origin), {
			text: node.data.slice(span.start, span.end),
			font,
			color,
		}),
	);
}

function htmlTexts(host: HTMLElement, origin: DOMRect): TextRun[] {
	const runs: TextRun[] = [];
	const walker = document.createTreeWalker(host, NodeFilter.SHOW_TEXT);
	const range = document.createRange();
	for (let node = walker.nextNode(); node; node = walker.nextNode())
		runs.push(...textRuns(node, origin, range));
	return runs;
}

/** An element with an inline style: SVG, or HTML inside a foreignObject. */
function styledElement(element: Element | undefined) {
	if (element instanceof SVGElement || element instanceof HTMLElement)
		return element;
	throw new Error("Expected a cloned element that takes inline styles");
}

function inlineStyles(source: Element, target: Element | undefined) {
	const computed = getComputedStyle(source);
	const { style } = styledElement(target);
	for (const property of INLINED_STYLES) {
		style.setProperty(property, computed.getPropertyValue(property));
	}
}

function serializeWithStyles(svg: SVGSVGElement): string {
	const clone = requireInstance(
		svg.cloneNode(true),
		SVGSVGElement,
		"chart clone",
	);
	const sources = [svg, ...svg.querySelectorAll("*")];
	const targets = [clone, ...clone.querySelectorAll("*")];
	for (const [i, source] of sources.entries()) inlineStyles(source, targets[i]);
	clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
	return new XMLSerializer().serializeToString(clone);
}

const fontDataUrl = cachedFontDataUrl(SITE_FONT_URL).pipe(
	Effect.provide(FontAssets.layer),
);

/** The font as a data URL: an SVG image cannot fetch the page's web fonts. */
const embeddedFontCss = Effect.fnUntraced(function* () {
	const dataUrl = yield* fontDataUrl;
	return `@font-face { font-family: "${SITE_FONT}"; font-weight: 100 900; font-stretch: 50% 150%; src: url(${dataUrl}) format("woff2"); }`;
});
