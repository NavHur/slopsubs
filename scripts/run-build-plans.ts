// The build-plans entry point: build-plans.ts stays importable without
// writing src/data/.

import { Effect } from "effect";
import { main } from "./build-plans.ts";
import { TextFiles } from "./effects/files.ts";

await Effect.runPromise(main.pipe(Effect.provide(TextFiles.layer)));
