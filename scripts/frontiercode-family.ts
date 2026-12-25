// The catalog family a Cognition FrontierCode model name stands for.

/** Cognition names whose normalized form isn't our family id. */
const FAMILY_ALIASES = new Map([
	// Cognition's "Muse Wonder 1.0" is the family we chart as muse-wonder.
	["muse-wonder-1-0", "muse-wonder"],
	// Cognition's "Beam 1.0" is the family we chart as reflection-beam.
	["beam-1-0", "reflection-beam"],
	// The 1214 build is what deepseek-v4-1-flash serves.
	["deepseek-v4-1-flash-1214", "deepseek-v4-1-flash"],
]);

/** "GPT-6.1 Sol" -> "gpt-6-1-sol", the slug our catalog uses. */
export function frontierCodeFamily(name: string): string {
	const slug = name
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, "-")
		.replace(/^-+|-+$/g, "");
	return FAMILY_ALIASES.get(slug) ?? slug;
}
