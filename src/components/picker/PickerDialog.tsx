import {
	type KeyboardEvent,
	type ReactNode,
	useEffectEvent,
	useLayoutEffect,
	useRef,
} from "react";

/** Tailwind's `lg` breakpoint, where the lists fit beside the chart. */
const WIDE_QUERY = "(min-width: 64rem)";

/**
 * Opens the dialog beside the chart on a wide screen, or over the page on a
 * narrow one, on its chosen tab. Closing it hands focus back to the word that
 * opened it. Crossing between the two closes it, since each opens its own way.
 */
function useOpenDialog(onClose: () => void) {
	const ref = useRef<HTMLDialogElement>(null);
	const close = useEffectEvent(onClose);
	useLayoutEffect(() => {
		const dialog = ref.current;
		if (!dialog) return undefined;
		const wide = window.matchMedia(WIDE_QUERY);
		if (wide.matches) dialog.show();
		else dialog.showModal();
		dialog.querySelector<HTMLElement>("[aria-selected=true]")?.focus();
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

/** The plan and model lists: a column beside the chart, or a phone's screen. */
export function PickerDialog({
	tabs,
	tab,
	onClose,
	children,
}: {
	/** Switches between the lists; stays put while they scroll. */
	tabs: ReactNode;
	/** The open tab, whose list starts from its top. */
	tab: string;
	onClose: () => void;
	children: ReactNode;
}) {
	const ref = useOpenDialog(onClose);
	function onKeyDown(event: KeyboardEvent) {
		if (event.key !== "Escape") return;
		// Stop here so the chart's own Escape keeps its pins.
		event.stopPropagation();
		onClose();
	}
	return (
		<dialog
			ref={ref}
			aria-label="Plans and models"
			onClose={onClose}
			onKeyDown={onKeyDown}
			className="ground flex-col text-fg open:flex max-lg:size-full max-lg:max-h-none max-lg:max-w-none lg:sticky lg:top-0 lg:max-h-dvh lg:w-full lg:self-start lg:border-l-(length:--edge) lg:border-fg"
		>
			<div className="flex shrink-0 items-center justify-between border-b-(length:--edge) border-fg px-(--gutter) lg:px-5">
				{tabs}
				<button type="button" onClick={onClose} className="action min-h-13">
					Done
				</button>
			</div>
			<div
				key={tab}
				className="overflow-y-auto overscroll-contain px-(--gutter) py-5 lg:px-5"
			>
				{children}
			</div>
		</dialog>
	);
}
