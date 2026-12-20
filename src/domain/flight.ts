// Scanning primitives shared by the readers of an AA page's Next.js flight
// payload, and by the importer reading slopalytics' JS bundle.

import { Effect, Schema } from "effect";
import { AaImportError } from "./aa-import-error";

const CHUNK_MARKER = "__next_f.push([1,";

const decodeChunkText = Schema.decodeUnknownEffect(
	Schema.fromJsonString(Schema.String),
);

const NESTING_DELTA: Record<string, number> = {
	"{": 1,
	"}": -1,
	"[": 1,
	"]": -1,
};

/** Where a model record (or another id-and-slug object) opens. */
export const MODEL_START_PATTERN = /\{"id":"[0-9a-f-]{36}","slug":"/g;

/** Index of the quote closing the string literal opened at `open`, by the
 * same quote character, or an index at or past the text's length when it
 * never closes (a trailing backslash skips one extra character). */
export function stringLiteralEnd(text: string, open: number): number {
	const quote = text[open];
	let i = open + 1;
	while (i < text.length && text[i] !== quote) i += text[i] === "\\" ? 2 : 1;
	return i;
}

/** Whether `key` is new to `seen`, which then records `reading` for it.
 * Fails when an earlier reading of the same key, from another page or from
 * the same list, differs. */
export const firstReading = Effect.fnUntraced(function* (
	seen: Map<string, string>,
	key: string,
	reading: string,
) {
	const earlier = seen.get(key);
	if (earlier === undefined) {
		seen.set(key, reading);
		return true;
	}
	if (earlier !== reading)
		return yield* new AaImportError({
			message: `AA's pages disagree on ${key}`,
		});
	return false;
});

/** End of the object or array opening at `start`, skipping brackets inside
 * strings. */
export const valueEnd = Effect.fnUntraced(function* (
	text: string,
	start: number,
) {
	let depth = 0;
	for (let i = start; i < text.length; i++) {
		if (text[i] === '"') i = stringLiteralEnd(text, i);
		else depth += NESTING_DELTA[text[i]] ?? 0;
		if (depth === 0) return i + 1;
	}
	return yield* new AaImportError({
		message: `Value at offset ${start} never closes`,
	});
});

const decodeObject = Schema.decodeUnknownEffect(
	Schema.fromJsonString(Schema.Record(Schema.String, Schema.Unknown)),
);

/** The object starting at `start`, parsed. */
export const objectAt = Effect.fnUntraced(function* (
	flight: string,
	start: number,
) {
	const text = flight.slice(start, yield* valueEnd(flight, start));
	return yield* decodeObject(text).pipe(
		Effect.mapError(
			(cause) =>
				new AaImportError({
					message: `Record at offset ${start} is not valid JSON`,
					cause,
				}),
		),
	);
});

/** Every model record in the payload, unvalidated: each id-and-slug object
 * that carries an Intelligence Index field, which a nested creator lacks. */
export const flightRecords = Effect.fnUntraced(function* (flight: string) {
	const records = yield* Effect.forEach(
		flight.matchAll(MODEL_START_PATTERN),
		(found) => objectAt(flight, found.index),
	);
	return records.filter((record) => Object.hasOwn(record, "intelligenceIndex"));
});

/** The string literal of the push chunk starting at `marker`, decoded. */
const decodeChunk = Effect.fnUntraced(function* (html: string, marker: number) {
	const open = marker + CHUNK_MARKER.length;
	if (html[open] !== '"')
		return yield* new AaImportError({
			message: `Flight chunk at offset ${marker} has no string literal`,
		});
	const close = stringLiteralEnd(html, open);
	const text = yield* decodeChunkText(html.slice(open, close + 1)).pipe(
		Effect.mapError(
			(cause) =>
				new AaImportError({
					message: `Flight chunk at offset ${marker} is not a JSON string`,
					cause,
				}),
		),
	);
	return { text, next: close + 1 };
});

/** Reconstructs the React Flight string from Next.js push chunks. */
export const flightFromHtml = Effect.fnUntraced(function* (html: string) {
	const chunks: string[] = [];
	let marker = html.indexOf(CHUNK_MARKER);
	while (marker >= 0) {
		const chunk = yield* decodeChunk(html, marker);
		chunks.push(chunk.text);
		marker = html.indexOf(CHUNK_MARKER, chunk.next);
	}
	if (!chunks.length)
		return yield* new AaImportError({
			message: "No flight chunks found in page",
		});
	return chunks.join("");
});
