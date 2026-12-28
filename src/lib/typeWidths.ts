/**
 * How wide the site's letters are, in thousandths of an em, from the space (32)
 * to the tilde (126). They only pick a size that fits, so a letter that isn't
 * here counts as a wide one. scripts/cut-font.py names the fonts.
 */
type Advances = readonly number[];
const FIRST_CHARACTER = 32;
const WIDE = 700;

/** Sofia Sans Extra Condensed at 1000: names, prices and headings. */
const DISPLAY: Advances = [
	126, 260, 395, 461, 460, 697, 489, 198, 226, 226, 324, 420, 291, 355, 265,
	351, 456, 405, 413, 427, 480, 438, 456, 428, 462, 454, 253, 276, 420, 420,
	420, 400, 680, 489, 457, 485, 485, 408, 403, 487, 495, 226, 226, 483, 374,
	603, 496, 488, 438, 488, 470, 423, 421, 488, 485, 671, 469, 468, 420, 220,
	351, 220, 407, 392, 265, 394, 406, 395, 406, 408, 307, 402, 409, 208, 208,
	429, 208, 604, 409, 406, 406, 406, 313, 377, 335, 407, 412, 584, 431, 407,
	379, 259, 217, 259, 420,
];

/** Sofia Sans Condensed at 800: bold text. */
const BOLD: Advances = [
	154, 240, 368, 500, 516, 768, 542, 191, 237, 238, 354, 489, 256, 390, 246,
	345, 490, 410, 449, 461, 487, 455, 486, 452, 488, 488, 239, 254, 489, 489,
	489, 413, 779, 497, 489, 526, 529, 444, 431, 536, 544, 231, 234, 511, 403,
	648, 545, 532, 465, 532, 504, 462, 448, 532, 508, 720, 485, 480, 455, 233,
	345, 233, 432, 433, 243, 420, 443, 432, 445, 439, 322, 431, 453, 211, 209,
	440, 211, 673, 453, 445, 442, 444, 319, 395, 341, 446, 432, 621, 436, 429,
	397, 255, 225, 255, 489,
];

function ems(text: string, advances: Advances): number {
	let thousandths = 0;
	for (const character of text)
		thousandths += advances[character.charCodeAt(0) - FIRST_CHARACTER] ?? WIDE;
	return thousandths / 1000;
}

/** The ems a name, price or heading takes on one line. */
export function displayEms(text: string): number {
	return ems(text, DISPLAY);
}

/** The ems bold text takes on one line. */
export function boldEms(text: string): number {
	return ems(text, BOLD);
}
