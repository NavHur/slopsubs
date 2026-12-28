import { cn } from "cn";
import { Price } from "./Price";

/** What a column costs, on a label when the answer names it. */
export function PriceTag({
	amount,
	isNamed,
}: {
	amount: string;
	isNamed: boolean;
}) {
	return (
		<p className={cn("price-tag", isNamed && "label")}>
			<Price amount={amount} />
			<b className="block">a month</b>
		</p>
	);
}
