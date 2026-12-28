import { frontier, leaderboards, plans } from "#/data";
import type { FamilyId, Frontier } from "#/domain/model";

/**
 * The charts' colors, handed to the covered models in order and then again
 * from the first. Each is 4.6:1 or more on the charts' ground in both themes,
 * so a model's name can be set in it. None is near the week's red, which on
 * this page means only the week, or a worse figure in a comparison.
 */
export const MODEL_COLORS = [
	"light-dark(#1a0e10, #ffffff)",
	"light-dark(#1565c9, #7ab6ff)",
	"light-dark(#00734f, #5fe0b0)",
	"light-dark(#8a5a00, #f2c14e)",
	"light-dark(#5b2bd0, #b9a6ff)",
	"light-dark(#0b7a85, #5fd6e0)",
	"light-dark(#a01a76, #ff9ad8)",
	"light-dark(#4d6b00, #c3e05a)",
	"light-dark(#a34a1c, #ffab6b)",
	"light-dark(#59607f, #a9afd0)",
	"light-dark(#7d2ab0, #dba0ff)",
	"light-dark(#6b3f2a, #d8a58c)",
] as const;

const familyEntries = Object.values(leaderboards)
	.flatMap((board) => board.models)
	.map((m) => [m.family, m] as const);
// A Map keeps the last entry per key, so reverse to keep each family's first.
familyEntries.reverse();
const firstOfFamily = new Map(familyEntries);

/** "Claude Opus 5.5" → "Opus 5.5", like the vendor's own shorthand. */
export function familyName(family: FamilyId): string {
	const name = firstOfFamily.get(family)?.name ?? family;
	return name.replace(/^Claude /, "");
}

function lettersAndDigits(text: string): string {
	return text.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
}

/** Whether a name has a word in it, however either is spaced or hyphenated:
 * "GPT-6.3" has "gpt6". */
function hasWord(name: string, word: string): boolean {
	return lettersAndDigits(name).includes(lettersAndDigits(word));
}

/** Whether each of these words is in the model's full name or its lab's. */
export function goesBy(family: FamilyId, words: string): boolean {
	const { name = family, labName = "" } = firstOfFamily.get(family) ?? {};
	return words
		.split(/\s+/)
		.every((word) => hasWord(labName, word) || hasWord(name, word));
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

const COLORS = new Map(
	COVERED_FAMILIES.map((family, i) => [
		family,
		MODEL_COLORS[i % MODEL_COLORS.length],
	]),
);

/** A model's own color, which it keeps unless another shown model has it. */
export function familyColor(family: FamilyId): string {
	return COLORS.get(family) ?? MODEL_COLORS[0];
}

/** The color a model's name, lines and points take on every chart. */
export type ModelColor = (family: FamilyId) => string;

/**
 * The colors with these models shown. In dataset order, a model whose own color
 * is taken gets the first that no shown model uses, while one is left.
 */
export function modelColors(shown: readonly FamilyId[]): ModelColor {
	const wanted = new Set(shown);
	const ordered = COVERED_FAMILIES.filter((family) => wanted.has(family));
	const owners = new Map<string, FamilyId>();
	for (const family of ordered)
		if (!owners.has(familyColor(family)))
			owners.set(familyColor(family), family);
	const free = MODEL_COLORS.filter((color) => !owners.has(color)).values();
	const colors = new Map(
		ordered.map((family) => {
			const own = familyColor(family);
			const color =
				owners.get(own) === family ? own : (free.next().value ?? own);
			return [family, color];
		}),
	);
	return (family) => colors.get(family) ?? familyColor(family);
}

type FrontierTier = Frontier[string]["tier"];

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
