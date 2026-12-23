// data.test.ts pins the file to its schema's output, so the page skips parsing.
import type { Plan } from "#/domain/model";

declare const plans: Plan[];
export default plans;
