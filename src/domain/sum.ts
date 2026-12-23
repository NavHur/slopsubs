/** The total of `amount` over the items, added in order. */
export function sumOf<Item>(
	items: readonly Item[],
	amount: (item: Item) => number,
): number {
	let total = 0;
	for (const item of items) total += amount(item);
	return total;
}
