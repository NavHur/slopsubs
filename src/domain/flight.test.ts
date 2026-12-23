import { Effect } from "effect";
import { expect, it } from "vite-plus/test";
import { AaImportError } from "./aa-import-error";
import { flightFromHtml as flightFromHtmlEffect } from "./flight";

function flightFromHtml(...args: Parameters<typeof flightFromHtmlEffect>) {
	return Effect.runSync(flightFromHtmlEffect(...args));
}

it("concatenates flight chunks in page order", () => {
	expect(
		flightFromHtml(
			'<script>self.__next_f.push([1,"first\\n"])</script><script>self.__next_f.push([1,"second"])</script>',
		),
	).toBe("first\nsecond");
});

it("rejects a flight chunk with no string literal", () => {
	expect(() => flightFromHtml("__next_f.push([1,42])")).toThrow(
		/has no string literal/,
	);
});

it("rejects a malformed flight chunk as an AA import error", () => {
	expect(() => flightFromHtml(String.raw`__next_f.push([1,"\q"])`)).toThrow(
		AaImportError,
	);
});

it("reports malformed HTML in the typed failure channel", () => {
	expect(Effect.runSync(Effect.flip(flightFromHtmlEffect("")))).toBeInstanceOf(
		AaImportError,
	);
});
