import type { ValuePoint } from "#/domain/value";
import { familyName } from "#/lib/families";
import { pointLabelOf } from "./valueFixtures";

export function indexOfLabel(html: string, label: string) {
	const index = html.indexOf(`aria-label="${label}`);
	if (index < 0) throw new Error(`no element labelled ${label}`);
	return index;
}

export const OPACITY = /opacity="([\d.]+)"/g;
export function opacitiesIn(html: string) {
	return [...html.matchAll(OPACITY)].map((m) => Number(m[1]));
}

export const TAG = /<(\/?)[a-zA-Z][^\s>/]*([^>]*?)(\/?)>/g;
export const OWN_OPACITY = / opacity="([\d.]+)"/;

/** The opacity of each element still open at the end of `html`; 1 if unset. */
export function openOpacities(html: string) {
	const open: number[] = [];
	for (const [, closing, attrs, selfClosing] of html.matchAll(TAG)) {
		if (closing) open.pop();
		else if (!selfClosing)
			open.push(Number(attrs.match(OWN_OPACITY)?.[1] ?? 1));
	}
	return open;
}

/** The opacities among them that fade. */
export function fading(opacities: readonly number[]) {
	return opacities.filter((o) => o < 1);
}

export function product(factors: readonly number[]) {
	return factors.reduce((acc, factor) => acc * factor, 1);
}

/** The markup before each point's `<g>`, found by the point's aria-label. */
export function beforePoint(html: string, p: ValuePoint) {
	return html.slice(0, indexOfLabel(html, pointLabelOf(p)));
}

/** The markup before the path of the series whose first point is `p`. */
export function beforeLine(html: string, p: ValuePoint) {
	const before = beforePoint(html, p);
	const path = before.lastIndexOf("<path d=");
	if (path < 0) throw new Error(`no series path before ${pointLabelOf(p)}`);
	return before.slice(0, path);
}

/** What a user sees of each point: its open ancestors' opacities multiplied. */
export function pointOpacities(html: string, points: readonly ValuePoint[]) {
	return points.map((p) => product(openOpacities(beforePoint(html, p))));
}

/** The same for each series' line, not counting the path's own opacity. */
export function lineOpacities(
	html: string,
	firstPoints: readonly ValuePoint[],
) {
	return firstPoints.map((p) => product(openOpacities(beforeLine(html, p))));
}

/** Each point's model tag, whose opacity follows its aria-label. */
export function tagOpacities(html: string, points: readonly ValuePoint[]) {
	return points.map((p) => {
		const label = `Highlight ${familyName(p.benchmark.family)}`;
		return opacitiesIn(html.slice(indexOfLabel(html, label)))[0];
	});
}
