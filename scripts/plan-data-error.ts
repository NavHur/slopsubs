import { Data } from "effect";

/** Plan data the build cannot ship: a code or research fix is needed. */
export class PlanDataError extends Data.TaggedError("PlanDataError")<{
	message: string;
	cause?: unknown;
}> {}
