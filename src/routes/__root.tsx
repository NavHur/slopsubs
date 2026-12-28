import { createRootRoute } from "@tanstack/react-router";

import { RootDocument } from "#/components/RootDocument";
import { SITE_FONT_URL } from "#/lib/webFont";
import appCss from "../styles.css?url";

/** Social cards need absolute URLs, so they name the primary domain. */
const SITE_URL = "https://slopsubs.com/";
const TITLE = "slopsubs: which AI plan covers your week";
const DESCRIPTION =
	"Set a week of work and see which AI subscription covers it for the least money, where the others run out, and what one benchmark task costs on each.";
/** Drawn by scripts/render-brand-images.ts. */
const CARD = {
	url: `${SITE_URL}og.png`,
	width: "1200",
	height: "630",
	alt: "“Which AI plan covers your week?” above the name slopsubs, set across Monday to Sunday: solid until Thursday, then hollow",
};

export const Route = createRootRoute({
	head: () => ({
		meta: [
			{ charSet: "utf-8" },
			{ name: "viewport", content: "width=device-width, initial-scale=1" },
			{ title: TITLE },
			{ name: "description", content: DESCRIPTION },
			{ property: "og:type", content: "website" },
			{ property: "og:site_name", content: "slopsubs" },
			{ property: "og:url", content: SITE_URL },
			{ property: "og:title", content: TITLE },
			{ property: "og:description", content: DESCRIPTION },
			{ property: "og:image", content: CARD.url },
			{ property: "og:image:width", content: CARD.width },
			{ property: "og:image:height", content: CARD.height },
			{ property: "og:image:alt", content: CARD.alt },
			{ name: "twitter:card", content: "summary_large_image" },
			{ name: "twitter:title", content: TITLE },
			{ name: "twitter:description", content: DESCRIPTION },
			{ name: "twitter:image", content: CARD.url },
		],
		links: [
			{ rel: "icon", href: "/favicon.svg", type: "image/svg+xml" },
			{ rel: "apple-touch-icon", href: "/apple-touch-icon.png" },
			// Fonts always fetch in CORS mode, so the preload must too or the
			// browser downloads the file twice.
			{
				rel: "preload",
				href: SITE_FONT_URL,
				as: "font",
				type: "font/woff2",
				crossOrigin: "anonymous",
			},
			{ rel: "stylesheet", href: appCss },
		],
	}),
	shellComponent: RootDocument,
});
