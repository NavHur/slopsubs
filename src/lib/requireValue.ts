/** `value`, or a named error where only a bug could leave it missing. */
export function requireValue<T>(value: T | null | undefined, name: string): T {
	if (value === null || value === undefined) throw new Error(`Missing ${name}`);
	return value;
}

/** `value` narrowed to `type`, or a named error when it is something else. */
export function requireInstance<V, T extends V>(
	value: V,
	type: abstract new (...args: never[]) => T,
	name: string,
): T {
	if (value instanceof type) return value;
	throw new Error(`Expected ${name} to be a ${type.name}`);
}
