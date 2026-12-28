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

/** The rules that each set the colors of a part of the page. */
const REGIONS = [".ground", ".plank", ".band", ".label", ".boxed", ".week"];

/** What a rule sets a custom property to; undefined when it doesn't. */
function setIn(rule: string, property: string): string | undefined {
	const start = css.indexOf(`\n${rule} {`);
	if (start === -1) throw new Error(`no rule for ${rule}`);
	const block = css.slice(start, css.indexOf("\n}", start));
	return block.match(new RegExp(`\\s${property}:\\s*([^;]+);`))?.[1];
}

/** A custom property's color in a region, followed through any `var()`. */
function colorIn(region: string, property: string): string {
	const value = [region, ":root", "@theme"]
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
	const ground = rgbOf(colorIn(".ground", "--bg"), theme);

	it.each(REGIONS)("read on %s", (region) => {
		const behind = rgbOf(colorIn(region, "--bg"), theme);
		for (const property of ["--fg", "--muted"]) {
			const text = rgbOf(colorIn(region, property), theme);
			expect(contrast(text, behind)).toBeGreaterThanOrEqual(AA);
		}
	});

	it.each(["better", "worse"] as const)(
		"read %s on the ground and its tint",
		(tone) => {
			const text = rgbOf(colorIn(".ground", `--color-${tone}`), theme);
			const chip = over(text, chipAlpha(tone), ground);
			expect(contrast(text, chip)).toBeGreaterThanOrEqual(AA);
			expect(contrast(text, ground)).toBeGreaterThanOrEqual(AA);
		},
	);

	it.each(MODEL_COLORS)("read as a model's name on the ground: %s", (color) => {
		expect(contrast(rgbOf(color, theme), ground)).toBeGreaterThanOrEqual(AA);
	});
});
