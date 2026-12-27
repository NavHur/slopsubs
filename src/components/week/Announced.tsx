import { useSettledText } from "./useSettledText";

/** Words for screen readers alone, said each time they change and settle. */
export function Announced({ text }: { text: string }) {
	return <output className="sr-only">{useSettledText(text)}</output>;
}
