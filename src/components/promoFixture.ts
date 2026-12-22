import { vi } from "vite-plus/test";
vi.mock("#/data", async (importOriginal) => {
	const data = await importOriginal<typeof import("#/data")>();
	const promo = {
		summary: "Double test usage",
		endsOn: "2027-01-03",
		url: "https://example.com/promo",
		usageFactor: 2,
	};
	return {
		...data,
		plans: data.plans.map((plan) => ({
			...plan,
			promotionByFamily:
				plan.lab === "anthropic"
					? Object.fromEntries(plan.families.map((f) => [f, promo]))
					: {},
		})),
	};
});
