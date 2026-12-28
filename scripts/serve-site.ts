// Serves the prerendered build in dist/client for scripts that drive it in a
// browser. Build first: `vp build`.

import { readFile } from "node:fs/promises";
import {
	createServer,
	type IncomingMessage,
	type OutgoingHttpHeaders,
	type Server,
} from "node:http";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";
import { Data, Effect, Layer, ManagedRuntime, Predicate, Schema } from "effect";
import {
	type ReadFileBytes,
	readBytesWith,
	TextFiles,
} from "./effects/files.ts";

const SITE_DIR = fileURLToPath(new URL("../dist/client", import.meta.url));

const CONTENT_TYPES = new Map([
	[".html", "text/html"],
	[".js", "text/javascript"],
	[".css", "text/css"],
	[".svg", "image/svg+xml"],
	[".png", "image/png"],
	[".json", "application/json"],
	[".woff2", "font/woff2"],
]);
/** What the site's host compresses, so files arrive here in the same order. */
const COMPRESSED = new Set([".html", ".js", ".css", ".svg", ".json"]);

const BASE_URL = "http://127.0.0.1";
const RequestTarget = Schema.String.check(
	Schema.makeFilter(
		(value) =>
			(value.startsWith("/") &&
				!/^\/[/\\]/.test(value) &&
				URL.canParse(value, BASE_URL)) ||
			"Expected a local request path",
	),
);

const isMissingFile = Schema.is(
	Schema.Struct({
		code: Schema.Literals(["ENOENT", "EISDIR"]),
	}),
);

class AssetNotFound extends Data.TaggedError("AssetNotFound")<{
	path: string;
}> {}

class AssetReadFailed extends Data.TaggedError("AssetReadFailed")<{
	path: string;
	cause: unknown;
}> {
	override get message() {
		return `Cannot read built asset ${this.path}: ${String(this.cause)}`;
	}
}

const readAsset = Effect.fnUntraced(function* (path: string) {
	const files = yield* TextFiles;
	return yield* files
		.readBytes(path)
		.pipe(
			Effect.mapError(({ cause }) =>
				isMissingFile(cause)
					? new AssetNotFound({ path })
					: new AssetReadFailed({ path, cause }),
			),
		);
});

/** The parts of a request and a response that serving an asset uses. */
type AssetRequest = Pick<IncomingMessage, "url">;
export type AssetResponse = {
	writeHead: (status: number, headers?: OutgoingHttpHeaders) => AssetResponse;
	end: (body?: Uint8Array) => void;
};

function emptyResponse(response: AssetResponse, status: number) {
	return Effect.sync(() => {
		response.writeHead(status).end();
	});
}

/** The file the site's host answers a path with: a page has its own, named
 * after it. */
function fileAt(path: string) {
	if (path.endsWith("/")) return `${path}index.html`;
	return extname(path) === "" ? `${path}.html` : path;
}

/** Serves the prerendered build. */
function serveAsset(request: AssetRequest, response: AssetResponse) {
	return Effect.gen(function* () {
		const target = yield* Schema.decodeUnknownEffect(RequestTarget)(
			request.url ?? "/",
		);
		const path = normalize(new URL(target, BASE_URL).pathname);
		const file = join(SITE_DIR, fileAt(path));
		const body = yield* readAsset(file);
		const extension = extname(file);
		const compressed = COMPRESSED.has(extension);
		response.writeHead(200, {
			"content-type":
				CONTENT_TYPES.get(extension) ?? "application/octet-stream",
			...(compressed && { "content-encoding": "gzip" }),
		});
		response.end(compressed ? gzipSync(body) : body);
	}).pipe(
		Effect.catchTags({
			SchemaError: () => emptyResponse(response, 400),
			AssetNotFound: () => emptyResponse(response, 404),
			AssetReadFailed: (error) =>
				emptyResponse(response, 500).pipe(Effect.andThen(Effect.fail(error))),
		}),
	);
}

class SiteListenFailed extends Data.TaggedError("SiteListenFailed")<{
	cause: Error;
}> {
	override get message() {
		return `Cannot listen on the preview loopback address: ${this.cause.message}`;
	}
}

function listen(server: Server) {
	return Effect.callback<Server, SiteListenFailed>((resume) => {
		function onError(cause: Error) {
			resume(Effect.fail(new SiteListenFailed({ cause })));
		}
		server.once("error", onError);
		server.listen(0, "127.0.0.1", () => {
			server.removeListener("error", onError);
			resume(Effect.succeed(server));
		});
	});
}

type AssetHandler = (
	request: AssetRequest,
	response: AssetResponse,
) => Promise<void>;

/** A server that leaves a rejected request unhandled, ending the process. */
function createAssetServer(handle: AssetHandler) {
	return createServer((request, response) => {
		void handle(request, response);
	});
}

function filesReading(readFileBytes: ReadFileBytes) {
	return Layer.effect(
		TextFiles,
		Effect.map(TextFiles, (files) => ({
			...files,
			readBytes: readBytesWith(readFileBytes),
		})),
	).pipe(Layer.provide(TextFiles.layer));
}

/** `serveSite` with its file reads and server creation replaceable. */
export const serveSiteWith = Effect.fnUntraced(function* ({
	readFileBytes = readFile,
	createSiteServer = createAssetServer,
}: {
	readFileBytes?: ReadFileBytes;
	createSiteServer?: (handle: AssetHandler) => Server;
}) {
	const runtime = ManagedRuntime.make(filesReading(readFileBytes));
	const server = createSiteServer((request, response) =>
		runtime.runPromise(serveAsset(request, response)),
	);
	server.once("close", () => {
		void runtime.dispose();
	});
	return yield* listen(server).pipe(
		Effect.onError(() => Effect.promise(() => runtime.dispose())),
	);
});

export const serveSite = serveSiteWith({});

class MissingSiteAddress extends Data.TaggedError("MissingSiteAddress") {
	override get message() {
		return "The site server has no TCP address";
	}
}

/** The server's origin, with a trailing slash. */
export const originOf = Effect.fnUntraced(function* (server: Server) {
	const address = server.address();
	if (!address || Predicate.isString(address)) {
		return yield* new MissingSiteAddress();
	}
	return `${BASE_URL}:${address.port}/`;
});

/** Await the close so the process cannot leave a listener or pending request. */
export function closeSite(server: Server) {
	return Effect.callback<void>((resume) => {
		server.close((error) => resume(error ? Effect.die(error) : Effect.void));
	});
}
