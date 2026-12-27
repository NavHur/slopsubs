// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { familyId } from "#/domain/test-ids";
import { useChartFocus } from "./chartFocus";
import { ModelTag } from "./ChartNames";
import { modelNamingFor, TAG_NAME_PX } from "./geometry";
import { useRovingFocus } from "./rovingFocus";

afterEach(cleanup);

const id = familyId("gpt");

function Tag({ name }: { name: string }) {
	const focus = useChartFocus([]);
	const roving = useRovingFocus([[id]]);
	return (
		<ModelTag
			model={{ id, name, color: "red" }}
			from={[0, 0]}
			at={[10, 10]}
			focus={focus}
			roving={roving(id)}
		/>
	);
}

/** The length the browser must draw the name at, whatever its font. */
function heldLength(name: string) {
	render(
		<svg>
			<Tag name={name} />
		</svg>,
	);
	return screen.getByText(name).getAttribute("textLength");
}

describe("ModelTag", () => {
	it("keeps a press on the label from starting a camera turn", () => {
		const turn = vi.fn<() => void>();
		render(
			<svg onPointerDown={turn}>
				<Tag name="GPT" />
			</svg>,
		);
		fireEvent.pointerDown(
			screen.getByRole("button", { name: "Highlight GPT" }),
		);
		expect(turn).not.toHaveBeenCalled();
	});

	it("holds a long name to the column beside the plot", () => {
		expect(heldLength("Nemotron 3 Ultra 550B A55B")).toBe(`${TAG_NAME_PX}`);
	});

	it("leaves a name that would need less than 15px to the legend", () => {
		expect(modelNamingFor(960, true, ["GPT"], 400)).toBe("tags");
		expect(modelNamingFor(960, true, ["GPT", "W".repeat(24)], 400)).toBe(
			"legend",
		);
	});

	it("leaves a short name at its own length", () => {
		expect(heldLength("GPT-6.3 Astra")).toBeNull();
	});
});
