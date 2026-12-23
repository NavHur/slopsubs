import { useEffect, useEffectEvent, useRef } from "react";
import { flushSync } from "react-dom";
import { isTextEntryTarget } from "#/lib/textEntry";

/** Whether a "/" keydown should focus `input`, rather than being typed. */
function isSlashShortcut(
	event: KeyboardEvent,
	input: HTMLInputElement | null,
): boolean {
	if (event.key !== "/" || event.metaKey || event.ctrlKey) return false;
	if (isTextEntryTarget(event.target)) return false;
	// The panel is hidden on phones until the sheet opens.
	return input?.closest("aside")?.checkVisibility() === true;
}

/**
 * Focuses `input` on "/" unless the user is already typing somewhere. `reveal`
 * runs first, to show the input if its tab is hidden.
 */
function useSlashToFocus(
	input: React.RefObject<HTMLInputElement | null>,
	reveal: () => void,
) {
	const onReveal = useEffectEvent(reveal);
	useEffect(() => {
		function onKey(event: KeyboardEvent) {
			if (!isSlashShortcut(event, input.current)) return;
			event.preventDefault();
			flushSync(() => onReveal());
			input.current?.focus();
		}
		window.addEventListener("keydown", onKey);
		return () => window.removeEventListener("keydown", onKey);
	}, [input]);
}

export function ModelSearch({
	query,
	onChange,
	onReveal,
}: {
	query: string;
	onChange: (query: string) => void;
	onReveal: () => void;
}) {
	const inputRef = useRef<HTMLInputElement>(null);
	useSlashToFocus(inputRef, onReveal);
	function onKeyDown(event: React.KeyboardEvent) {
		if (event.key !== "Escape" || query === "") return;
		// Clear the query first; a second Escape closes the phone sheet.
		event.nativeEvent.stopPropagation();
		onChange("");
	}
	return (
		<div className="flex min-w-0 flex-1 items-center gap-2 border-b border-line text-13md focus-within:border-muted max-lg:text-15md">
			<SearchIcon />
			<input
				ref={inputRef}
				type="search"
				value={query}
				onChange={(event) => onChange(event.target.value)}
				onKeyDown={onKeyDown}
				placeholder="Find models"
				aria-label="Find a model"
				className="min-w-0 flex-1 bg-transparent py-1.5 text-fg placeholder:text-subtle focus:outline-none max-lg:min-h-11 [&::-webkit-search-cancel-button]:hidden"
			/>
			<SearchSuffix query={query} onClear={() => onChange("")} />
		</div>
	);
}

/** The "/" hint, or once something is typed, the button that clears it. */
function SearchSuffix({
	query,
	onClear,
}: {
	query: string;
	onClear: () => void;
}) {
	return query === "" ? (
		<kbd className="font-sans text-11md text-subtle max-lg:hidden">/</kbd>
	) : (
		<button
			type="button"
			aria-label="Clear search"
			onClick={onClear}
			className="px-1 text-subtle hover:text-fg max-lg:min-h-11 max-lg:px-2"
		>
			×
		</button>
	);
}

function SearchIcon() {
	return (
		<svg
			aria-hidden="true"
			viewBox="0 0 16 16"
			className="size-3.5 shrink-0 text-subtle"
			fill="none"
			stroke="currentColor"
			strokeWidth="1.5"
		>
			<circle cx="7" cy="7" r="4.5" />
			<path d="m10.5 10.5 3.5 3.5" strokeLinecap="round" />
		</svg>
	);
}
