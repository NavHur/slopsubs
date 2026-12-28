import { plans } from "#/data";
import type { Plan } from "#/domain/model";
import { markedPrice, starNote } from "#/lib/verdictCopy";
import { InlineSelect } from "../InlineSelect";

const NOTHING = "nothing yet";

/** The list's own footnote: its stars show only while it is open. */
const STAR = starNote(plans);

/** Every plan by who sells it, each group cheapest first. */
const SELLERS = [...Map.groupBy(plans, (plan) => plan.vendor)].map(
	([vendor, sold]) => ({
		vendor,
		sold: [...sold].sort((a, b) => a.monthlyPriceUsd - b.monthlyPriceUsd),
	}),
);

/** The plan the visitor pays for already, out of every plan on the site. */
export function OwnPlanSelect({
	own,
	onChange,
}: {
	own: Plan | null;
	onChange: (id: string | undefined) => void;
}) {
	return (
		<InlineSelect
			label="The plan you pay for"
			text={own?.label ?? NOTHING}
			end="."
			value={own?.id ?? ""}
			onChange={(id) => onChange(id || undefined)}
		>
			<option value="">{NOTHING}</option>
			{SELLERS.map(({ vendor, sold }) => (
				<optgroup key={vendor} label={vendor}>
					{sold.map((plan) => (
						<option key={plan.id} value={plan.id}>
							{plan.label}, {markedPrice(plan)}
						</option>
					))}
				</optgroup>
			))}
			{STAR && <option disabled>{STAR}</option>}
		</InlineSelect>
	);
}
