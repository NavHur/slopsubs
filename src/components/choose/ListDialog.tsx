import { cn } from "cn";
import {
	type KeyboardEvent,
	type ReactNode,
	useEffectEvent,
	useId,
	useLayoutEffect,
	useRef,
} from "react";
import { ANSWER_ID } from "../page/anchors";

/** From this wide on, a list stands beside the page; see choose.css. */
const WIDE_QUERY = "(min-width: 64rem)";

function isWide(): boolean {
	return window.matchMedia(WIDE_QUERY).matches;
}

/** Opens the list beside the page where there is room, else over it. */
function openAtWidth(dialog: HTMLDialogElement) {
	if (isWide()) dialog.show();
	else dialog.showModal();
}

/** Gives the focus back to what opened the list, or to the answer if that is
 * gone: a swapped plan takes its button along. */
function closeKeepingFocus(dialog: HTMLDialogElement) {
	dialog.close();
	const focused = document.activeElement;
	if (focused === document.body || dialog.contains(focused))
		document.getElementById(ANSWER_ID)?.focus();
}

/** Opens the dialog. It closes when the window crosses the width at which lists
 * stand beside the page, or the browser closes it. */
function useOpenDialog(onClose: () => void) {
	const ref = useRef<HTMLDialogElement>(null);
	const close = useEffectEvent(onClose);
	useLayoutEffect(() => {
		const dialog = ref.current;
		if (!dialog) return undefined;
		openAtWidth(dialog);
		const wide = window.matchMedia(WIDE_QUERY);
		function onCross() {
			close();
		}
		wide.addEventListener("change", onCross);
		return () => {
			wide.removeEventListener("change", onCross);
			closeKeepingFocus(dialog);
		};
	}, []);
	return ref;
}

/** A list beside the page, or over the whole of a phone's screen. */
export function ListDialog({
	title,
	region,
	onClose,
	children,
}: {
	title: string;
	region: "band" | "week";
	onClose: () => void;
	children: ReactNode;
}) {
	const ref = useOpenDialog(onClose);
	const titleId = useId();
	/** The browser closes only a list over the page on Escape. The key stops
	 * here, or the chart behind would let go of its pins too. */
	function closeOnEscape(event: KeyboardEvent) {
		if (event.key !== "Escape") return;
		event.stopPropagation();
		if (isWide()) onClose();
	}
	return (
		<dialog
			ref={ref}
			aria-labelledby={titleId}
			onClose={onClose}
			onKeyDown={closeOnEscape}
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
