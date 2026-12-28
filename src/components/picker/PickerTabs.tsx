import { cn } from "cn";
import { type KeyboardEvent, type ReactNode, useRef } from "react";

export type PickerTab = "plans" | "models";

const TABS = [
	{ id: "plans", label: "Plans" },
	{ id: "models", label: "Models" },
] as const satisfies readonly { id: PickerTab; label: string }[];

const PANEL_ID = "picker-panel";

function tabId(tab: PickerTab) {
	return `picker-tab-${tab}`;
}

/** Two tabs, so either arrow key leads to the other one. */
function otherTab(tab: PickerTab): PickerTab {
	return tab === "plans" ? "models" : "plans";
}

/** The tabs over the plan and model lists, each with how many are picked. */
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
			className="-ml-3 flex self-stretch"
		>
			{TABS.map(({ id, label }) => (
				<Tab
					key={id}
					id={id}
					text={`${label} ${counts[id]}`}
					open={id === tab}
					onSelect={onSelect}
					onKeyDown={onKeyDown}
				/>
			))}
		</div>
	);
}

/** One tab; only the open one is a Tab stop, as the arrows reach the other. */
function Tab({
	id,
	text,
	open,
	onSelect,
	onKeyDown,
}: {
	id: PickerTab;
	text: string;
	open: boolean;
	onSelect: (tab: PickerTab) => void;
	onKeyDown: (event: KeyboardEvent) => void;
}) {
	return (
		<button
			id={tabId(id)}
			type="button"
			role="tab"
			aria-selected={open}
			aria-controls={open ? PANEL_ID : undefined}
			tabIndex={open ? 0 : -1}
			onClick={() => onSelect(id)}
			onKeyDown={onKeyDown}
			className={cn(
				"min-h-13 cursor-pointer px-3 display text-28md",
				open ? "plank" : "hover:underline",
			)}
		>
			{text}
		</button>
	);
}

/** The open tab's list. */
export function PickerPanel({
	tab,
	children,
}: {
	tab: PickerTab;
	children: ReactNode;
}) {
	return (
		<div role="tabpanel" id={PANEL_ID} aria-labelledby={tabId(tab)}>
			{children}
		</div>
	);
}
