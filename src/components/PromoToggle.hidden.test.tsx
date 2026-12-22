import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vite-plus/test";
import { PromoToggle } from "./PromoToggle";
vi.mock("#/data", async (importOriginal) => {
	const data = await importOriginal<typeof import("#/data")>();
	return {
		...data,
		plans: data.plans.map((plan) => ({ ...plan, promotionByFamily: {} })),
	};
});
it("hides promo pricing when no plan has a usage promotion", () => {
	expect(
		renderToStaticMarkup(
			<PromoToggle view={{ promos: true }} onViewChange={() => {}} />,
		),
	).toBe("");
});
