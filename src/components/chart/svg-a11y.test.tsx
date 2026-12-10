// @vitest-environment happy-dom
import { cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vite-plus/test";
import { FocusablePoint } from "./FocusablePoint";
import { LabelledGroupSvg } from "./LabelledGroupSvg";

afterEach(cleanup);

it("keeps fixed SVG semantics even when wider props are spread", () => {
	const widerProps = { role: "img", tabIndex: -1, "aria-label": "Point" };
	const onKeyDown = vi.fn();
	const view = render(
		<LabelledGroupSvg {...widerProps} aria-label="Chart">
			<FocusablePoint {...widerProps} onKeyDown={onKeyDown} />
		</LabelledGroupSvg>,
	);
	const group = view.getByRole("group", { name: "Chart" });
	const point = view.getByRole("button", { name: "Point" });
	expect(group.getAttribute("tabindex")).toBe("-1");
	expect(point.getAttribute("tabindex")).toBe("0");
	fireEvent.keyDown(point, { key: "Enter" });
	expect(onKeyDown).toHaveBeenCalledOnce();
});
