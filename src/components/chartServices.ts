import { createContext } from "react";
import { exportChartPng } from "#/lib/chart-export";
import { RouteLinkedPins } from "./RouteLinkedPins";

/** What a chart section takes from outside the page; tests provide their own. */
export const ChartServicesContext = createContext({
	LinkedPins: RouteLinkedPins,
	exportChartPng,
});
