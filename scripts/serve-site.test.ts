import { createServer, type Server } from "node:http";
import { Effect } from "effect";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import type { ReadFileBytes } from "./effects/files.ts";
import { type AssetResponse, originOf, serveSiteWith } from "./serve-site.ts";

type CreateSiteServer = NonNullable<
	Parameters<typeof serveSiteWith>[0]["createSiteServer"]
>;
type AssetHandler = Parameters<CreateSiteServer>[0];

const readFileBytes = vi.fn<ReadFileBytes>();
const handlers: AssetHandler[] = [];
function createSiteServer(handle: AssetHandler) {
	handlers.push(handle);
	return createServer((request, response) => {
		void handle(request, response);
	});
}
const site = serveSiteWith({ readFileBytes, createSiteServer });

let server: Server | undefined;
afterEach(async () => {
	await new Promise<void>((resolve, reject) => {
		if (!server) {
			resolve();
			return;
		}
		server.close((error) => (error ? reject(error) : resolve()));
	});
	handlers.length = 0;
	vi.resetAllMocks();
});

function fakeResponse() {
	const response = {
		writeHead: vi.fn<AssetResponse["writeHead"]>(),
		end: vi.fn<AssetResponse["end"]>(),
	};
	response.writeHead.mockReturnValue(response);
	return response;
}

describe("built site server", () => {
	it.each([
		["/", "index.html", "text/html", "gzip"],
		["/plans?scale=log", "plans.html", "text/html", "gzip"],
		["/assets/app.js", "assets/app.js", "text/javascript", "gzip"],
		["/asset.bin", "asset.bin", "application/octet-stream", null],
	])("serves %s", async (path, file, contentType, encoding) => {
		readFileBytes.mockResolvedValue(Buffer.from("built asset"));
		server = await Effect.runPromise(site);
		const response = await fetch(
			new URL(path, Effect.runSync(originOf(server))),
		);
		expect(response.status).toBe(200);
		expect(response.headers.get("content-type")).toBe(contentType);
		expect(response.headers.get("content-encoding")).toBe(encoding);
		expect(await response.text()).toBe("built asset");
		const [[read, options]] = readFileBytes.mock.calls;
		expect(String(read)).toContain(`/dist/client/${file}`);
		expect(options.signal).toBeInstanceOf(AbortSignal);
	});
	it.each(["ENOENT", "EISDIR"])("returns an empty 404 for %s", async (code) => {
		readFileBytes.mockRejectedValue(
			Object.assign(new Error("missing"), { code }),
		);
		server = await Effect.runPromise(site);
		const response = await fetch(
			new URL("missing", Effect.runSync(originOf(server))),
		);
		expect(response.status).toBe(404);
		expect(await response.text()).toBe("");
	});
});

describe("built site server failures", () => {
	it("rejects a request target outside the local origin before reading files", async () => {
		server = await Effect.runPromise(site);
		const [handle] = handlers;
		const response = fakeResponse();
		await expect(
			handle({ url: "//different-origin.example/app.js" }, response),
		).resolves.toBeUndefined();
		expect(response.writeHead).toHaveBeenCalledWith(400);
		expect(readFileBytes).not.toHaveBeenCalled();
	});

	it("answers 500 and rethrows any other read failure", async () => {
		const failure = Object.assign(new Error("denied"), { code: "EACCES" });
		readFileBytes.mockRejectedValue(failure);
		server = await Effect.runPromise(site);
		const [handle] = handlers;
		const response = fakeResponse();
		await expect(handle({ url: "/app.js" }, response)).rejects.toMatchObject({
			_tag: "AssetReadFailed",
			cause: failure,
		});
		expect(response.writeHead).toHaveBeenCalledWith(500);
		expect(response.end).toHaveBeenCalledExactlyOnceWith();
	});
});
