// @vitest-environment happy-dom
import { cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vite-plus/test";
import { FocusablePoint } from "./FocusablePoint";
import { LabelledGroupSvg } from "./LabelledGroupSvg";
import type { RovingItemProps } from "./rovingFocus";

afterEach(cleanup);

it("keeps fixed SVG semantics even when wider props are spread", () => {
	const widerProps = { role: "img", tabIndex: -1, "aria-label": "Point" };
	const onKeyDown = vi.fn<() => void>();
	const roving: RovingItemProps = {
		tabIndex: 0,
		"data-roving-group": "chart",
		"data-roving-key": "point",
		onFocus: vi.fn<RovingItemProps["onFocus"]>(),
		onKeyDown: vi.fn<RovingItemProps["onKeyDown"]>(),
	};
	const view = render(
		<LabelledGroupSvg {...widerProps} aria-label="Chart">
			<FocusablePoint {...widerProps} roving={roving} onKeyDown={onKeyDown} />
		</LabelledGroupSvg>,
	);
	const group = view.getByRole("group", { name: "Chart" });
	const point = view.getByRole("button", { name: "Point" });
	expect(group.getAttribute("tabindex")).toBe("-1");
	expect(point.getAttribute("tabindex")).toBe("0");
	fireEvent.keyDown(point, { key: "Enter" });
	expect(onKeyDown).toHaveBeenCalledOnce();
});
