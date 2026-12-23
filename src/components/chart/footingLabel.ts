import type { Footing } from "#/lib/footing";

export const FOOTING_LABEL = {
	plan: "Published or measured cap",
	estimated: "Estimated cap",
	api: "API price",
} satisfies Record<Footing, string>;
