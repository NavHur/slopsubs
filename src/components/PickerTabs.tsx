import { type KeyboardEvent, type ReactNode, useRef } from "react";

export type PickerTab = "plans" | "models";

const TABS = [
	{ id: "plans", label: "Plans" },
	{ id: "models", label: "Models" },
] as const satisfies readonly { id: PickerTab; label: string }[];

function tabId(tab: PickerTab) {
	return `picker-tab-${tab}`;
}
function panelId(tab: PickerTab) {
	return `picker-panel-${tab}`;
}

/** Two tabs, so either arrow key leads to the other one. */
function otherTab(tab: PickerTab): PickerTab {
	return tab === "plans" ? "models" : "plans";
}

/** The tabs over the plan and model lists, each with how many are selected. */
export function PickerTabs({
	tab,
	counts,
	onSelect,
}: {
	tab: PickerTab;
	counts: Record<PickerTab, number>;
	onSelect: (tab: PickerTab) => void;
}) {
	const list = useRef<HTMLDivElement>(null);
	function onKeyDown(event: KeyboardEvent) {
		if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
		event.preventDefault();
		const next = otherTab(tab);
		onSelect(next);
		list.current?.querySelector<HTMLElement>(`#${tabId(next)}`)?.focus();
	}
	return (
		<div
			ref={list}
			role="tablist"
			aria-label="Plans and models"
			className="flex gap-6 self-stretch"
		>
			{TABS.map(({ id, label }) => (
				<button
					key={id}
					id={tabId(id)}
					type="button"
					role="tab"
					aria-selected={id === tab}
					aria-controls={panelId(id)}
					tabIndex={id === tab ? 0 : -1}
					onClick={() => onSelect(id)}
					onKeyDown={onKeyDown}
					className="-mb-px flex items-center gap-1.5 border-b-2 border-transparent text-15md text-muted transition-colors hover:text-fg aria-selected:border-accent aria-selected:font-medium aria-selected:text-fg lg:text-14md"
				>
					{label}
					<span className="text-12md font-normal text-subtle tabular-nums">
						{counts[id]}
					</span>
				</button>
			))}
		</div>
	);
}

/** The list a tab shows. It stays mounted while hidden, keeping its search. */
export function PickerPanel({
	id,
	tab,
	children,
}: {
	id: PickerTab;
	/** The selected tab. */
	tab: PickerTab;
	children: ReactNode;
}) {
	return (
		<div
			role="tabpanel"
			id={panelId(id)}
			aria-labelledby={tabId(id)}
			hidden={id !== tab}
		>
			{children}
		</div>
	);
}
