import { displayEms } from "./typeWidths";

/** A name as it is set on the front of its box. */
export type BoxName = {
	/** The name in one or two parts, a phone's lines. */
	lines: string[];
	/** The ems it takes on one line. */
	whole: number;
	/** The ems that the wider of its parts takes. */
	widest: number;
};

/** Splits a name at the space that leaves its longer part shortest. */
export function boxName(name: string): BoxName {
	const words = name.split(" ");
	let best = { lines: [name], widest: displayEms(name) };
	for (let i = 1; i < words.length; i++) {
		const lines = [words.slice(0, i).join(" "), words.slice(i).join(" ")];
		const widest = Math.max(...lines.map(displayEms));
		if (widest < best.widest) best = { lines, widest };
	}
	return { ...best, whole: displayEms(name) };
}
