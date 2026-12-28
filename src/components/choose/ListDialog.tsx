import { cn } from "cn";
import {
	type KeyboardEvent,
	type ReactNode,
	useEffectEvent,
	useId,
	useLayoutEffect,
	useRef,
} from "react";

/** From this wide on, the lists stand beside the page; see choose.css. */
const WIDE_QUERY = "(min-width: 64rem)";

/** Opens the dialog over the page. It closes when the window grows wide enough
 * for the lists to stand beside the page, or the browser closes it. */
function useOpenDialog(onClose: () => void) {
	const ref = useRef<HTMLDialogElement>(null);
	const close = useEffectEvent(onClose);
	useLayoutEffect(() => {
		const dialog = ref.current;
		if (!dialog) return undefined;
		dialog.showModal();
		const wide = window.matchMedia(WIDE_QUERY);
		function onCross() {
			close();
		}
		wide.addEventListener("change", onCross);
		return () => {
			wide.removeEventListener("change", onCross);
			dialog.close();
		};
	}, []);
	return ref;
}

/** The browser closes the list on Escape. The key stops there, or the chart
 * behind would let go of its pins too. */
function keepEscape(event: KeyboardEvent) {
	if (event.key === "Escape") event.stopPropagation();
}

/** A list over the whole of a phone's screen. */
export function ListDialog({
	title,
	region,
	onClose,
	children,
}: {
	title: string;
	/** The colors that the list has beside the page too. */
	region: "band" | "week";
	onClose: () => void;
	children: ReactNode;
}) {
	const ref = useOpenDialog(onClose);
	const titleId = useId();
	return (
		<dialog
			ref={ref}
			aria-labelledby={titleId}
			onClose={onClose}
			onKeyDown={keepEscape}
			className={cn("list-dialog", region)}
		>
			<div className="list-dialog-head">
				<h2 id={titleId} className="display text-44md">
					{title}
				</h2>
				<button type="button" onClick={onClose} className="solid label">
					Done
				</button>
			</div>
			{children}
		</dialog>
	);
}
