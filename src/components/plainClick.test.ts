import { expect, it } from "vite-plus/test";
import { isPlainPrimaryClick } from "./plainClick";

const plain = {
	button: 0,
	metaKey: false,
	ctrlKey: false,
	shiftKey: false,
	altKey: false,
	defaultPrevented: false,
};

it("handles an unmodified left click", () => {
	expect(isPlainPrimaryClick(plain)).toBe(true);
});

it.each([
	["ctrl", { ctrlKey: true }],
	["cmd", { metaKey: true }],
	["shift", { shiftKey: true }],
	["alt", { altKey: true }],
	["middle button", { button: 1 }],
	["already handled", { defaultPrevented: true }],
])("leaves a %s click to the browser", (_name, change) => {
	expect(isPlainPrimaryClick({ ...plain, ...change })).toBe(false);
});
