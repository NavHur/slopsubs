import { frontier, leaderboards, plans } from "#/data";
import type { FamilyId, Frontier } from "#/domain/model";

const LAB_COLORS = new Map(
	Object.entries({
		anthropic: "light-dark(#ae5235, #df9477)",
		openai: "light-dark(#586878, #c5cbd3)",
		google: "light-dark(#218347, #56ca80)",
		xai: "light-dark(#6d55bd, #9b94ee)",
		meta: "light-dark(#1d5aa8, #4b96ff)",
		xiaomi: "light-dark(#c25a12, #ff9a52)",
		zai: "light-dark(#3557b7, #7aa2f7)",
		kimi: "light-dark(#444, #d6d6d6)",
		deepseek: "light-dark(#3047c8, #6d84ff)",
		minimax: "light-dark(#b0306a, #f06aa5)",
		alibaba: "light-dark(#6b3fb5, #b08cf5)",
		mistral: "light-dark(#c2410c, #fb8a4c)",
	}),
);
const FALLBACK_COLOR = "light-dark(#666, #aaa)";

const familyEntries = Object.values(leaderboards)
	.flatMap((board) => board.models)
	.map((m) => [m.family, m] as const);
// A Map keeps the last entry per key, so reverse to keep each family's first.
familyEntries.reverse();
const firstOfFamily = new Map(familyEntries);

export function familyColor(family: FamilyId): string {
	const frontierFamily = frontier[family];
	if (frontierFamily) return frontierFamily.color;
	const lab = firstOfFamily.get(family)?.lab;
	return (lab ? LAB_COLORS.get(lab) : undefined) ?? FALLBACK_COLOR;
}

/** The color a model's name, lines and points take on every chart. */
export type ModelColor = (family: FamilyId) => string;

/** "Claude Opus 5.5" → "Opus 5.5", like the vendor's own shorthand. */
export function familyName(family: FamilyId): string {
	const name = firstOfFamily.get(family)?.name ?? family;
	return name.replace(/^Claude /, "");
}

export function familyLab(family: FamilyId): string {
	return firstOfFamily.get(family)?.labName ?? "";
}

/** Whether a "Find models" query names the family or its lab. */
export function familyMatches(family: FamilyId, query: string): boolean {
	const needle = query.trim().toLowerCase();
	const model = firstOfFamily.get(family);
	const haystack = [family, model?.name, model?.labName].join(" ");
	return haystack.toLowerCase().includes(needle);
}

/** The lab's id in the benchmark data, such as "anthropic". */
export function familyLabId(family: FamilyId): string {
	return firstOfFamily.get(family)?.lab ?? "";
}

const FRONTIER: readonly string[] = Object.keys(frontier);

/** Families a plan covers, frontier first, in dataset order. */
export const COVERED_FAMILIES: FamilyId[] = [
	...new Set(plans.flatMap((p) => p.families)),
].sort((a, b) => rank(a) - rank(b));

function rank(family: FamilyId): number {
	const index = FRONTIER.indexOf(family);
	return index === -1 ? FRONTIER.length : index;
}

type FrontierTier = Frontier[string]["tier"];
export const FRONTIER_TIERS: readonly FrontierTier[] = [
	"Small",
	"Medium",
	"Large",
];

export function frontierTier(family: FamilyId): FrontierTier | null {
	return frontier[family]?.tier ?? null;
}

/** The covered families on the frontier, in dataset order. */
export const FRONTIER_FAMILIES: readonly FamilyId[] = COVERED_FAMILIES.filter(
	(f) => frontierTier(f) !== null,
);
/** Every other covered family. */
export const NOTABLE_FAMILIES: readonly FamilyId[] = COVERED_FAMILIES.filter(
	(f) => frontierTier(f) === null,
);
