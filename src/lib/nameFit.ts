/**
 * Anybody's advances at weight 900 and normal width, in thousandths of an em,
 * from the space (32) to the tilde (126). They only pick how wide to set a
 * name; `textLength` then makes it span exactly, in any font.
 */
const ADVANCES = [
	262, 307, 344, 851, 701, 824, 879, 212, 412, 418, 565, 560, 350, 494, 280,
	558, 672, 634, 688, 684, 678, 678, 684, 612, 675, 687, 286, 337, 463, 561,
	462, 700, 1005, 787, 734, 727, 728, 606, 564, 753, 750, 350, 728, 704, 553,
	1006, 869, 749, 702, 749, 724, 737, 690, 754, 751, 1110, 753, 770, 626, 430,
	576, 431, 433, 701, 367, 728, 724, 682, 732, 724, 544, 734, 718, 332, 348,
	696, 332, 1052, 714, 726, 724, 726, 716, 718, 567, 713, 696, 1049, 719, 696,
	596, 450, 240, 445, 490,
];
const FIRST_CHARACTER = 32;
const TYPICAL_ADVANCE = 700;

/** The width axis's ends, and what a name's length becomes at each. */
const NARROWEST = { stretch: 50, length: 0.515 };
const WIDEST = { stretch: 150, length: 1.486 };

/** How to set a name so it spans a week. */
export type NameFit = {
	/** The font's width axis, in percent. */
	stretch: number;
	/** The part of the full type size it is set at: under 1 for a long name. */
	size: number;
	/** Whether the letters are spread apart, too few to fill the week. */
	spread: boolean;
};

function normalLength(name: string): number {
	let thousandths = 0;
	for (const character of name)
		thousandths +=
			ADVANCES[character.charCodeAt(0) - FIRST_CHARACTER] ?? TYPICAL_ADVANCE;
	return thousandths / 1000;
}

/** Sets `name` across `span` ems of the full type size. */
export function nameFit(name: string, span: number): NameFit {
	const length = span / normalLength(name);
	if (length < NARROWEST.length)
		return {
			stretch: NARROWEST.stretch,
			size: length / NARROWEST.length,
			spread: false,
		};
	const end = length < 1 ? NARROWEST : WIDEST;
	const towardsEnd = Math.min(1, (length - 1) / (end.length - 1));
	return {
		stretch: 100 + (end.stretch - 100) * towardsEnd,
		size: 1,
		spread: length > WIDEST.length,
	};
}
