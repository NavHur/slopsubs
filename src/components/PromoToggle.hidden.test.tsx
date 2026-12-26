import * as Struct from "effect/Struct";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vite-plus/test";
import { plans } from "#/data";
import type { Plan } from "#/domain/model";
import { PromoRow } from "./PromoRow";

function unpromoted(plan: Plan): Plan {
	return Struct.assign(plan, { promotionByFamily: {} });
}

it("hides promo pricing when no plan has a usage promotion", () => {
	expect(
		renderToStaticMarkup(
			<PromoRow
				view={{ promos: true }}
				onViewChange={vi.fn<() => void>()}
				plans={plans.map(unpromoted)}
			/>,
		),
	).toBe("");
});
