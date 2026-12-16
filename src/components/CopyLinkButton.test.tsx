// @vitest-environment happy-dom
import {
	cleanup,
	fireEvent,
	render,
	screen,
	waitFor,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { CopyLinkButton } from "./HeaderActions";

const LINK = "https://slopsubs.com/?chart=tradeoffs";

afterEach(() => {
	cleanup();
	vi.restoreAllMocks();
	vi.unstubAllGlobals();
});

/** The button by what its label says, idle labels for both pointers included. */
const button = (name: RegExp) => screen.getByRole("button", { name });

function stubClipboard(writeText: (text: string) => Promise<void>) {
	const clipboard = { writeText: vi.fn(writeText) };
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
		vi.spyOn(console, "error").mockImplementation(() => {});
		const clipboard = stubClipboard(() =>
			Promise.reject(new DOMException("Denied", "NotAllowedError")),
		);
		render(<CopyLinkButton link={() => LINK} />);
		fireEvent.click(button(/Copy link/));
		await screen.findByRole("button", { name: "Copy failed" });
		clipboard.writeText.mockResolvedValueOnce(undefined);
		fireEvent.click(button(/Copy failed/));
		await screen.findByRole("button", { name: "Link copied" });
	});

	it("fails visibly where there is no clipboard", async () => {
		vi.spyOn(console, "error").mockImplementation(() => {});
		vi.stubGlobal("navigator", {});
		render(<CopyLinkButton link={() => LINK} />);
		fireEvent.click(button(/Copy link/));
		await screen.findByRole("button", { name: "Copy failed" });
	});

	it("hands the link to the share sheet on a touch screen", async () => {
		const share = vi.fn(() => Promise.resolve());
		const clipboard = { writeText: vi.fn() };
		vi.stubGlobal("navigator", { share, clipboard });
		vi.stubGlobal("matchMedia", (query: string) => ({
			matches: query === "(pointer: coarse)",
		}));
		render(<CopyLinkButton link={() => LINK} />);
		fireEvent.click(button(/Share link/));
		await waitFor(() => expect(share).toHaveBeenCalledWith({ url: LINK }));
		expect(clipboard.writeText).not.toHaveBeenCalled();
	});
});
