import { priceParts } from "#/lib/priceParts";

/** A price in the largest type, its cents small and raised. */
export function Price({ amount }: { amount: string }) {
	const { dollars, raised } = priceParts(amount);
	return (
		<>
			<span className="sr-only">{amount} </span>
			<span aria-hidden="true" className="price display">
				{dollars}
				{raised && <small>{raised}</small>}
			</span>
		</>
	);
}
