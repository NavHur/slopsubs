// @vitest-environment happy-dom
import {
	cleanup,
	fireEvent,
	render,
	screen,
	waitFor,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { CopyLinkButton } from "./CopyLinkButton";

const LINK = "https://slopsubs.com/?chart=tradeoffs";

afterEach(() => {
	cleanup();
	vi.restoreAllMocks();
	vi.unstubAllGlobals();
});

/** The button by what its label says, idle labels for both pointers included. */
function button(name: RegExp) {
	return screen.getByRole("button", { name });
}

type WriteText = (text: string) => Promise<void>;

function stubClipboard(writeText: WriteText) {
	const clipboard = { writeText: vi.fn<WriteText>(writeText) };
	vi.stubGlobal("navigator", { clipboard });
	return clipboard;
}

describe("CopyLinkButton", () => {
	it("copies the link, says so, then returns to its label", async () => {
		const clipboard = stubClipboard(() => Promise.resolve());
		render(<CopyLinkButton link={() => LINK} />);
		fireEvent.click(button(/Copy link/));
		await screen.findByRole("button", { name: "Link copied" });
		expect(clipboard.writeText).toHaveBeenCalledWith(LINK);
		await waitFor(() => expect(button(/Copy link/)).toBeDefined(), {
			timeout: 3000,
		});
	});

	it("shows a failed copy until the next press", async () => {
		vi.stubGlobal("reportError", vi.fn());
		const clipboard = stubClipboard(() =>
			Promise.reject(new DOMException("Denied", "NotAllowedError")),
		);
		render(<CopyLinkButton link={() => LINK} />);
		fireEvent.click(button(/Copy link/));
		await screen.findByRole("button", { name: "Copy failed" });
		clipboard.writeText.mockResolvedValueOnce(undefined);
		fireEvent.click(button(/Copy failed/));
		expect(
			await screen.findByRole("button", { name: "Link copied" }),
		).toBeDefined();
	});

	it("fails visibly where there is no clipboard", async () => {
		vi.stubGlobal("reportError", vi.fn());
		vi.stubGlobal("navigator", {});
		render(<CopyLinkButton link={() => LINK} />);
		fireEvent.click(button(/Copy link/));
		expect(
			await screen.findByRole("button", { name: "Copy failed" }),
		).toBeDefined();
	});
});

function touchShare(share: () => Promise<void>) {
	const clipboard = { writeText: vi.fn<WriteText>(() => Promise.resolve()) };
	vi.stubGlobal("navigator", { share, clipboard });
	vi.stubGlobal("matchMedia", (query: string) => ({
		matches: query === "(pointer: coarse)",
	}));
	render(<CopyLinkButton link={() => LINK} />);
	fireEvent.click(button(/Share link/));
	return clipboard;
}

describe("CopyLinkButton on a touch screen", () => {
	it("copies when the share sheet fails", async () => {
		const clipboard = touchShare(() =>
			Promise.reject(new DOMException("Unavailable", "NotSupportedError")),
		);
		await screen.findByRole("button", { name: "Link copied" });
		expect(clipboard.writeText).toHaveBeenCalledWith(LINK);
	});

	it("returns to idle without copying when the sheet is dismissed", async () => {
		const share = vi.fn<() => Promise<void>>(() =>
			Promise.reject(new DOMException("Cancelled", "AbortError")),
		);
		const clipboard = touchShare(share);
		await waitFor(() => expect(share).toHaveBeenCalledWith({ url: LINK }));
		expect(button(/Share link/)).toBeDefined();
		expect(clipboard.writeText).not.toHaveBeenCalled();
	});

	it("hands the link to the share sheet on a touch screen", async () => {
		const share = vi.fn<() => Promise<void>>(() => Promise.resolve());
		const clipboard = touchShare(share);
		await waitFor(() => expect(share).toHaveBeenCalledWith({ url: LINK }));
		expect(clipboard.writeText).not.toHaveBeenCalled();
	});
});
