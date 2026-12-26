/** Part of a text, by its characters. */
export type Span = { start: number; end: number };

/** Where a drawn piece of text sits. */
type Row = { top: number; height: number };

/** The lines a text wraps onto: a word lower than the line before it starts
 * the next. The canvas draws each on its own, since it never wraps. */
export function textLines(text: string, rowOf: (span: Span) => Row): Span[] {
	const lines: Span[] = [];
	for (const { index, 0: word } of text.matchAll(/\S+/gu)) {
		const span = { start: index, end: index + word.length };
		const line = lines.at(-1);
		if (line && isLevel(rowOf(line), rowOf(span))) line.end = span.end;
		else lines.push(span);
	}
	return lines;
}

function isLevel(line: Row, word: Row) {
	return word.top < line.top + line.height / 2;
}
