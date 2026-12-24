import type { ValuePoint } from "#/domain/value";

/** Points no other point beats on both cost (lower) and score (higher). */
export function paretoFrontier<
	P extends Pick<ValuePoint, "costPerTaskUsd" | "score">,
>(points: readonly P[]): P[] {
	const byCost = [...points].sort(
		(a, b) => a.costPerTaskUsd - b.costPerTaskUsd || b.score - a.score,
	);
	let best = Number.NEGATIVE_INFINITY;
	return byCost.filter((p) => {
		if (p.score <= best) return false;
		best = p.score;
		return true;
	});
}

/**
 * Spreads end-of-line labels vertically so none sit closer than `gap`,
 * keeping each as near its line's anchor as the bounds allow.
 */
export function spreadLabels<A extends { id: string; anchorY: number }>({
	anchors,
	gap,
	top,
	bottom,
}: {
	anchors: readonly A[];
	gap: number;
	top: number;
	bottom: number;
}): (A & { y: number })[] {
	const placed: (A & { y: number })[] = [];
	for (const anchor of [...anchors].sort((a, b) => a.anchorY - b.anchorY)) {
		const previous = placed.at(-1);
		const floor = previous ? previous.y + gap : top;
		placed.push({ ...anchor, y: Math.max(anchor.anchorY, floor) });
	}
	for (let i = placed.length - 1; i >= 0; i--) {
		const ceiling = i === placed.length - 1 ? bottom : placed[i + 1].y - gap;
		placed[i].y = Math.min(placed[i].y, ceiling);
	}
	return placed;
}
