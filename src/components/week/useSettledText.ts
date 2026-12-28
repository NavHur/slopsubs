import { useEffect, useState } from "react";

const SETTLE_MS = 700;

/**
 * `text` for a screen reader to announce: each change to it, once it has held
 * still, and nothing for the text the page opened with.
 */
export function useSettledText(text: string): string {
	const [said, setSaid] = useState({ text, changed: false });
	useEffect(() => {
		if (text === said.text) return undefined;
		const timer = setTimeout(() => setSaid({ text, changed: true }), SETTLE_MS);
		return () => clearTimeout(timer);
	}, [text, said.text]);
	return said.changed ? said.text : "";
}
