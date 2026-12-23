// data.test.ts pins the file to its schema's output, so the page skips parsing.
import type { ChartData } from "#/domain/model";

declare const chart: ChartData;
export default chart;
