import textUrl from "#/fonts/sofia-condensed.woff2?url";
import displayUrl from "#/fonts/sofia-extra-condensed.woff2?url";

/** The family `src/styles.css` sets text and the charts in. */
export const TEXT_FONT = "Sofia Sans Condensed";

/** The characters the page prints, at every weight text uses, in one variable
 * file: the root route preloads it and the PNG export embeds it. */
export const TEXT_FONT_URL = textUrl;

/** Names, prices and headings, at their one weight; preloaded too. */
export const DISPLAY_FONT_URL = displayUrl;
