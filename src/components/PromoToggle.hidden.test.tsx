import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vite-plus/test";
import { PromoToggle } from "./PromoToggle";
vi.mock("#/data", () => ({ plans: [{ promotionByFamily: {} }] }));
it("hides promo pricing when no plan has a usage promotion", () => {
	expect(
		renderToStaticMarkup(
			<PromoToggle view={{ promos: true }} onViewChange={() => {}} />,
		),
	).toBe("");
});
