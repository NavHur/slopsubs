// @vitest-environment happy-dom
import { act, cleanup, renderHook } from "@testing-library/react";
import {
	afterEach,
	beforeEach,
	describe,
	expect,
	it,
	vi,
} from "vite-plus/test";
import { VIEW_PRESETS } from "./projection";
import { useCameraLink } from "./useCameraLink";

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
	cleanup();
	vi.useRealTimers();
});

function camera(linked?: string) {
	const write = vi.fn<(camera: string | undefined) => void>();
	const hook = renderHook(
		(link: string | undefined) => useCameraLink({ linked: link, write }),
		{ initialProps: linked },
	);
	return { ...hook, write };
}

describe("the linked camera", () => {
	it("opens at the link's angle, held to the chart's limits", () => {
		expect(camera().result.current.angles).toEqual(VIEW_PRESETS.perspective);
		expect(camera("30,-10").result.current.angles).toEqual({
			yaw: 30,
			pitch: -10,
		});
		expect(camera("200,89").result.current.angles).toEqual({
			yaw: -160,
			pitch: 80,
		});
	});

	it("writes a turn once it rests, and leaves the picture as turned", () => {
		const { result, rerender, write } = camera();
		act(() => result.current.turnTo({ yaw: 10.4, pitch: 5 }));
		act(() => result.current.turnTo({ yaw: 20.4, pitch: 5 }));
		expect(write).not.toHaveBeenCalled();
		act(() => {
			vi.runAllTimers();
		});
		expect(write.mock.calls).toEqual([["20,5"]]);
		rerender("20,5");
		expect(result.current.angles).toEqual({ yaw: 20.4, pitch: 5 });
	});

	it("leaves the default angle out of the link, and follows another link", () => {
		const { result, rerender, write } = camera("30,0");
		act(() => result.current.turnTo(VIEW_PRESETS.perspective));
		act(() => {
			vi.runAllTimers();
		});
		expect(write.mock.calls).toEqual([[undefined]]);
		rerender(undefined);
		rerender("0,0");
		expect(result.current.angles).toEqual(VIEW_PRESETS["time-score"]);
	});
});
