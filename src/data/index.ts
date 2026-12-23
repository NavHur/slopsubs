// Each file's type is declared beside it, in its `.d.json.ts`.
import chart from "./chart-benchmarks.json";
import plansJson from "./plans.json";
import samplesJson from "./samples.json";

export const { frontier, leaderboards } = chart;
export const plans = plansJson;
export const samples = samplesJson;
