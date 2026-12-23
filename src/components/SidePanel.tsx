import { cn } from "cn";
import { type RefObject, useEffect, useLayoutEffect, useRef } from "react";

/** Tailwind's `lg` breakpoint, where the sheet becomes the sidebar. */
const WIDE_QUERY = "(min-width: 64rem)";

/**
 * Calls `onClose` on Escape, or when the viewport widens past `lg`: the sheet
 * only exists below it, so the page must not stay inert or scroll-locked
 * behind the sidebar. Returns the cleanup.
 */
function listenForDismiss(onClose: () => void): () => void {
	function onKey(event: KeyboardEvent) {
		if (event.key === "Escape") onClose();
	}
	const wide = window.matchMedia(WIDE_QUERY);
	function onWide() {
		if (wide.matches) onClose();
	}
	onWide();
	window.addEventListener("keydown", onKey);
	wide.addEventListener("change", onWide);
	return () => {
		window.removeEventListener("keydown", onKey);
		wide.removeEventListener("change", onWide);
	};
}

/**
 * While `open`, moves focus to `initial`; on close, returns it to `opener`,
 * which a tap may never have focused (Safari does not focus clicked buttons).
 */
function useFocusWhileOpen(
	open: boolean,
	initial: RefObject<HTMLElement | null>,
	opener: RefObject<HTMLElement | null>,
) {
	useEffect(() => {
		if (!open) return undefined;
		const returnTo = opener.current;
		initial.current?.focus({ focusVisible: false });
		return () => returnTo?.focus();
	}, [open, initial, opener]);
}

/** While `open`, locks the page's scroll and listens for dismissal. */
function useSheetLock(open: boolean, onClose: () => void) {
	useEffect(() => {
		if (!open) return undefined;
		const { overflow } = document.body.style;
		document.body.style.overflow = "hidden";
		const stopListening = listenForDismiss(onClose);
		return () => {
			document.body.style.overflow = overflow;
			stopListening();
		};
	}, [open, onClose]);
}

/** Starts the panel from the top when what it shows changes. */
function useScrollToTop(panel: RefObject<HTMLElement | null>, view: string) {
	const shown = useRef<string>(null);
	useLayoutEffect(() => {
		if (shown.current === view) return;
		shown.current = view;
		panel.current?.scrollTo({ top: 0 });
	}, [panel, view]);
}

function PanelHeader({
	tabs,
	doneRef,
	onClose,
}: {
	tabs: React.ReactNode;
	doneRef: RefObject<HTMLButtonElement | null>;
	onClose: () => void;
}) {
	return (
		<div className="sticky top-0 z-10 flex h-[60px] items-center justify-between border-b border-line bg-bg px-4 lg:h-(--section-nav-h) lg:px-5">
			{tabs}
			<button
				ref={doneRef}
				type="button"
				onClick={onClose}
				className="-mr-2 min-h-11 px-2 text-15md font-medium text-accent lg:hidden"
			>
				Done
			</button>
		</div>
	);
}

/**
 * The sidebar on wide screens; below `lg` a full-screen sheet that opens
 * over the chart, like a native picker. The caller makes the rest of the
 * page `inert` while it is open, and closing it refocuses `opener`.
 */
export function SidePanel({
	title,
	tabs,
	view,
	open,
	onClose,
	opener,
	children,
}: {
	title: string;
	/** Switches what the panel shows; stays put while the rest scrolls. */
	tabs: React.ReactNode;
	/** Names what the panel shows, so a change starts it from the top. */
	view: string;
	open: boolean;
	onClose: () => void;
	/** The control that opens the sheet, refocused when it closes. */
	opener: RefObject<HTMLElement | null>;
	children: React.ReactNode;
}) {
	const doneRef = useRef<HTMLButtonElement>(null);
	const panelRef = useRef<HTMLElement>(null);
	useFocusWhileOpen(open, doneRef, opener);

	useSheetLock(open, onClose);
	useScrollToTop(panelRef, view);

	return (
		<aside
			ref={panelRef}
			aria-label={title}
			className={cn(
				"scroll-pt-[60px] lg:scroll-pt-(--section-nav-h) border-line bg-bg lg:block lg:overflow-y-auto lg:border-l",
				open
					? "max-lg:fixed max-lg:inset-0 max-lg:z-40 max-lg:overflow-y-auto max-lg:overscroll-contain"
					: "max-lg:hidden",
			)}
		>
			<PanelHeader tabs={tabs} doneRef={doneRef} onClose={onClose} />
			<div className="px-4 py-5 lg:px-5 lg:py-4">{children}</div>
		</aside>
	);
}
