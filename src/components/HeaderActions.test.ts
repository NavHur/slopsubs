// @vitest-environment happy-dom
import {
	afterEach,
	beforeEach,
	describe,
	expect,
	it,
	type Mock,
	vi,
} from "vite-plus/test";
import { observeDismissal } from "./dismissal";

function mountDisclosure() {
	const root = document.createElement("div");
	const inside = root.appendChild(document.createElement("span"));
	const trigger = root.appendChild(document.createElement("button"));
	const outside = document.createElement("span");
	document.body.append(root, outside);
	return { root, inside, trigger, outside };
}

function keydown(key: string) {
	const event = new KeyboardEvent("keydown", { key, bubbles: true });
	return { event, stopped: vi.spyOn(event, "stopPropagation") };
}

function dispatch(target: Node, type: string) {
	target.dispatchEvent(new Event(type, { bubbles: true }));
}

let nodes: ReturnType<typeof mountDisclosure>;
let close: Mock<() => void>;
let focus: Mock<() => void>;
let stop: () => void;

beforeEach(() => {
	nodes = mountDisclosure();
	close = vi.fn<() => void>();
	focus = vi.fn<() => void>();
	nodes.trigger.focus = focus;
	stop = observeDismissal(
		{ current: nodes.root },
		{ current: nodes.trigger },
		close,
	);
});
afterEach(() => {
	stop();
	document.body.replaceChildren();
});

describe("observeDismissal, presses and focus", () => {
	it.each(["pointerdown", "focusin"])("closes on %s outside", (type) => {
		dispatch(nodes.outside, type);
		expect(close).toHaveBeenCalledTimes(1);
	});

	it.each(["pointerdown", "focusin"])("stays open on %s inside", (type) => {
		dispatch(nodes.inside, type);
		expect(close).not.toHaveBeenCalled();
	});
});

describe("observeDismissal, keys and cleanup", () => {
	it("closes on Escape, refocuses the trigger and stops it propagating", () => {
		const { event, stopped } = keydown("Escape");
		nodes.outside.dispatchEvent(event);
		expect(close).toHaveBeenCalledTimes(1);
		expect(focus).toHaveBeenCalledTimes(1);
		expect(stopped).toHaveBeenCalledTimes(1);
	});

	it("ignores other keys", () => {
		const { event, stopped } = keydown("a");
		nodes.outside.dispatchEvent(event);
		expect(close).not.toHaveBeenCalled();
		expect(stopped).not.toHaveBeenCalled();
	});

	it("stops reacting once cleaned up", () => {
		stop();
		const { event, stopped } = keydown("Escape");
		dispatch(nodes.outside, "pointerdown");
		dispatch(nodes.outside, "focusin");
		nodes.outside.dispatchEvent(event);
		expect(close).not.toHaveBeenCalled();
		expect(focus).not.toHaveBeenCalled();
		expect(stopped).not.toHaveBeenCalled();
	});
});
