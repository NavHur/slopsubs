import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as Schema from "effect/Schema";
import * as SchemaTransformation from "effect/SchemaTransformation";

/** A shared link can contain fields this version cannot read. */
export function optionalValid<S extends Schema.Constraint>(schema: S) {
	return Schema.optional(schema).pipe(
		Schema.catchDecoding<Schema.optional<S>>(() =>
			Effect.succeed(Option.some(undefined)),
		),
	);
}

export function withFallback<S extends Schema.Constraint>(
	schema: S,
	fallback: NoInfer<S["Type"]>,
) {
	const defaulted = Schema.withDecodingDefaultType<S>(Effect.succeed(fallback))(
		schema,
	);
	return defaulted.pipe(
		Schema.catchDecoding<typeof defaulted>(() =>
			Effect.succeed(Option.some(fallback)),
		),
	);
}

/** A list of IDs decoded item by item, so retired ones leave the rest. */
function knownList<T extends string>(
	known: readonly T[],
	resolve: (kept: T[], providedCount: number) => T[] | undefined,
) {
	const item = Schema.Literals(known);
	const isKnown = Schema.is(item);
	const input = Schema.UndefinedOr(Schema.Array(Schema.Unknown));
	const output = Schema.UndefinedOr(Schema.mutable(Schema.Array(item)));
	return input.pipe(
		Schema.decodeTo(
			output,
			SchemaTransformation.transform({
				decode: (items) =>
					items === undefined
						? undefined
						: resolve(items.filter(isKnown), items.length),
				encode: (items) => items,
			}),
		),
	);
}

export function knownItems<T extends string>(
	known: readonly T[],
	resolve: (kept: T[], providedCount: number) => T[] | undefined,
) {
	return optionalValid(knownList(known, resolve));
}

/** A list that names only unknown IDs comes from a stale link, so it reads as
 * unset; an empty list stays a deliberate "none selected". */
function unlessStale<T>(kept: T[], providedCount: number): T[] | undefined {
	return providedCount > 0 && kept.length === 0
		? undefined
		: [...new Set(kept)];
}

/** A selection of IDs this version knows. */
export function knownSelection<T extends string>(known: readonly T[]) {
	return knownItems(known, unlessStale);
}

/** The same, or the word a link has in its place when the page selects. */
export function selectionOr<T extends string, M extends string>(
	mark: M,
	known: readonly T[],
) {
	return optionalValid(
		Schema.Union([Schema.Literal(mark), knownList(known, unlessStale)]),
	);
}
