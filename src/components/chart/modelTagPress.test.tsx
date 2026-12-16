// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import type { ModelGroup } from "#/lib/series";
import { useChartFocus } from "./chartFocus";
import { ModelTag } from "./ChartParts";
import { useRovingFocus } from "./rovingFocus";

afterEach(cleanup);

const model = { id: "gpt", name: "GPT", color: "red" } as unknown as ModelGroup;

function Tag() {
	const focus = useChartFocus({ current: null }, []);
	const roving = useRovingFocus([[model.id]]);
	return (
		<ModelTag
			model={model}
			from={[0, 0]}
			at={[10, 10]}
			focus={focus}
			roving={roving(model.id)}
		/>
	);
}

describe("ModelTag press", () => {
	it("keeps a press on the label from starting a camera turn", () => {
		const turn = vi.fn();
		render(
			<svg onPointerDown={turn}>
				<Tag />
			</svg>,
		);
		fireEvent.pointerDown(
			screen.getByRole("button", { name: "Highlight GPT" }),
		);
		expect(turn).not.toHaveBeenCalled();
	});
});
