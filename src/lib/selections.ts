/** Both selections must contain distinct items. */
export function sameMembers<T>(a: readonly T[], b: readonly T[]): boolean {
	const members = new Set(b);
	return a.length === b.length && a.every((x) => members.has(x));
}

export function toggled<T>(list: readonly T[], item: T): T[] {
	return list.includes(item) ? list.filter((x) => x !== item) : [...list, item];
}
