import { readFileSync } from "node:fs";
import { describe, expect, it } from "vite-plus/test";
import { CHIP_BACKGROUND } from "#/components/chart/pointMetrics";
import { MODEL_COLORS } from "#/lib/families";

const css = readFileSync(new URL("./styles.css", import.meta.url), "utf8");

type Rgb = [number, number, number];
const THEMES = ["light", "dark"] as const;
type Theme = (typeof THEMES)[number];

function mapRgb(rgb: Rgb, map: (channel: number, i: number) => number): Rgb {
	const [r, g, b] = rgb;
	return [map(r, 0), map(g, 1), map(b, 2)];
}

/** A `#rrggbb` or `light-dark(#rrggbb, #rrggbb)` color in one theme. */
function rgbOf(color: string, theme: Theme): Rgb {
	const hexes = color.match(/(?<=#)\w{6}\b/g) ?? [];
	const hex = hexes.at(theme === "light" ? 0 : -1);
	if (hex === undefined) throw new Error(`no hex color in ${color}`);
	return mapRgb([0, 2, 4], (i) => Number.parseInt(hex.slice(i, i + 2), 16));
}

/** The regions of the page, and the rules whose colors each one takes, the
 * nearest first. */
const REGIONS = {
	ground: [":root"],
	band: [".band", ":root"],
	paper: [".paper", ":root"],
} as const;
type Region = keyof typeof REGIONS;

/** What a rule sets a custom property to; undefined when it doesn't. */
function setIn(rule: string, property: string): string | undefined {
	const start = css.indexOf(`\n${rule} {`);
	const block = css.slice(start, css.indexOf("\n}", start));
	return block.match(new RegExp(`\\s${property}:\\s*([^;]+);`))?.[1];
}

/** A custom property's color in a region, followed through any `var()`. */
function colorIn(region: Region, property: string): string {
	const value = [...REGIONS[region], "@theme"]
		.map((rule) => setIn(rule, property))
		.find((found) => found !== undefined);
	if (value === undefined) throw new Error(`${property} isn't set`);
	const inner = value.match(/^var\((--[\w-]+)\)$/)?.[1];
	return inner ? colorIn(region, inner) : value;
}

function luminance(rgb: Rgb) {
	const [r, g, b] = mapRgb(rgb, (c) => {
		const s = c / 255;
		return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
	});
	return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: Rgb, b: Rgb) {
	const [hi, lo] = [luminance(a), luminance(b)].toSorted((x, y) => y - x);
	return (hi + 0.05) / (lo + 0.05);
}

function over(fg: Rgb, alpha: number, bg: Rgb): Rgb {
	return mapRgb(fg, (c, i) => c * alpha + bg[i] * (1 - alpha));
}

/** The tint's opacity, read from the chip's class so the two cannot drift. */
function chipAlpha(tone: "better" | "worse") {
	const match = CHIP_BACKGROUND[tone].match(/\/(\d+)$/);
	if (!match) throw new Error(`no opacity in ${CHIP_BACKGROUND[tone]}`);
	return Number(match[1]) / 100;
}

/** WCAG AA for text of any size. */
const AA = 4.5;

describe.each(THEMES)("the colors of text in %s", (theme) => {
	const paper = rgbOf(colorIn("paper", "--bg"), theme);

	it.each([
		["ground", "--fg"],
		["ground", "--ink"],
		["ground", "--muted"],
		["band", "--fg"],
		["band", "--ink"],
		["band", "--muted"],
		["paper", "--fg"],
		["paper", "--ink"],
		["paper", "--muted"],
	] as const)("read on the %s: %s", (region, property) => {
		const text = rgbOf(colorIn(region, property), theme);
		const behind = rgbOf(colorIn(region, "--bg"), theme);
		expect(contrast(text, behind)).toBeGreaterThanOrEqual(AA);
	});

	it.each(["ground", "band"] as const)(
		"read on the stripes of the %s",
		(region) => {
			const stripe = rgbOf(colorIn(region, "--color-stripe"), theme);
			const text = rgbOf(colorIn(region, "--fg"), theme);
			expect(contrast(text, stripe)).toBeGreaterThanOrEqual(AA);
		},
	);

	it("read on lime", () => {
		const lime = rgbOf(colorIn("ground", "--color-lime"), theme);
		const ink = rgbOf(colorIn("ground", "--color-on-lime"), theme);
		expect(contrast(ink, lime)).toBeGreaterThanOrEqual(AA);
	});

	it.each(["better", "worse"] as const)(
		"read %s on paper and its tint",
		(tone) => {
			const text = rgbOf(colorIn("paper", `--color-${tone}`), theme);
			const chip = over(text, chipAlpha(tone), paper);
			expect(contrast(text, chip)).toBeGreaterThanOrEqual(AA);
			expect(contrast(text, paper)).toBeGreaterThanOrEqual(AA);
		},
	);

	it.each(MODEL_COLORS)("read as a model's name on paper: %s", (color) => {
		expect(contrast(rgbOf(color, theme), paper)).toBeGreaterThanOrEqual(AA);
	});
});
