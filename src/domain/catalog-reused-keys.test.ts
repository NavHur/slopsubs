import { describe, expect, it } from "vite-plus/test";
import { catalogOf, run } from "./aa-task-figures-test-fixtures";
import { evalPagesOf, modelRecord, type Who } from "./aa-test-pages";
import {
	aaModel,
	mergeCatalog,
	NO_SITE_COSTS,
	NONE_ACCEPTED,
	point,
} from "./catalog-test-fixtures";

const FLASH = "deepseek-v4-1-flash";
const FLASH_1017 = "deepseek-v4-1-flash-1017";

// AA gave the September release's key to Flash 1214.
const AA_1214 = aaModel(FLASH, "DeepSeek V4.1 Flash 1214 (Max)", {
	release: FLASH,
	releaseDate: "2026-12-14",
	intelligenceIndex: 40.64,
});
const AA_1017 = aaModel(FLASH_1017, "DeepSeek V4.1 Flash 1017 (Max)", {
	release: FLASH_1017,
	releaseDate: "2026-10-17",
	intelligenceIndex: 32.5,
});
const SEPTEMBER = point({
	id: FLASH,
	family: FLASH,
	name: "DeepSeek V4.1 Flash",
	released: "2026-09-10",
	deprecated: true,
	score: null,
});
const OCTOBER = point({
	id: FLASH_1017,
	family: FLASH_1017,
	name: "DeepSeek V4.1 Flash 1017",
	released: "2026-10-17",
	score: 32.5,
});

function merge(flash: typeof SEPTEMBER, coveredFamilies = [FLASH_1017]) {
	return mergeCatalog([AA_1214, AA_1017], [flash, OCTOBER], {
		coveredFamilies: new Set(coveredFamilies),
		siteCosts: NO_SITE_COSTS,
		acceptedPoints: NONE_ACCEPTED,
	});
}

describe("mergeCatalog on a key AA gave to another release", () => {
	it("leaves out both releases when no plan covers the key, and says why", () => {
		const merged = merge(SEPTEMBER);
		expect(merged.models.map((m) => m.id)).toEqual([FLASH_1017]);
		expect(merged.unlisted).toEqual([FLASH]);
		expect(merged.skipped).toEqual([FLASH]);
		expect(merged.warnings).toContain(
			`${FLASH}@max is DeepSeek V4.1 Flash 1214 (2026-12-14) on AA, DeepSeek V4.1 Flash (2026-09-10) on slopalytics; left out`,
		);
	});

	it("stops when a plan covers the key", () => {
		expect(() => merge(SEPTEMBER, [FLASH, FLASH_1017])).toThrow(
			/deepseek-v4-1-flash@max is DeepSeek V4.1 Flash 1214 .* on AA, DeepSeek V4.1 Flash /,
		);
	});

	it("takes the new release once slopalytics lists it", () => {
		const { models } = merge({
			...SEPTEMBER,
			name: "DeepSeek V4.1 Flash 1214",
			released: "2026-12-14",
			deprecated: false,
		});
		expect(models[0]).toMatchObject({
			id: FLASH,
			deprecated: false,
			score: 40.64,
		});
	});

	it.each([
		["a corrected date", { name: "DeepSeek V4.1 Flash 1214" }],
		["a different spelling", { released: "2026-12-14" }],
	])("still joins one release with %s", (_, over) => {
		const merged = merge({ ...SEPTEMBER, ...over });
		expect(merged.models.map((m) => m.id)).toEqual([FLASH, FLASH_1017]);
	});
});

describe("mergeCatalog on names that differ only by a dated suffix", () => {
	const family = "qwen3-8-max";
	const dated = point({
		id: family,
		family,
		name: "Qwen3.8 Max (0902)",
		released: "2026-09-02",
	});

	it.each(["2026-09-02", "2026-09-23"])(
		"joins the same dated name AA dates %s",
		(releaseDate) => {
			const aa = aaModel(family, "Qwen3.8 Max (0902) (Max)", {
				release: family,
				releaseDate,
				intelligenceIndex: 58.41,
			});
			const { models } = mergeCatalog([aa], [dated], {
				coveredFamilies: new Set([family]),
				siteCosts: NO_SITE_COSTS,
				acceptedPoints: NONE_ACCEPTED,
			});
			expect(models.map((m) => m.id)).toEqual([family]);
		},
	);

	it.each([
		"Qwen3.8 Max (1115) (Max)",
		"Qwen3.8 Max (1115)",
		"Qwen3.8 Max (Max)",
	])("stops when AA gives the covered key to %s", (name) => {
		const aa = aaModel(family, name, {
			release: family,
			releaseDate: "2026-11-15",
		});
		expect(() =>
			mergeCatalog([aa], [dated], {
				coveredFamilies: new Set([family]),
				siteCosts: NO_SITE_COSTS,
				acceptedPoints: NONE_ACCEPTED,
			}),
		).toThrow(/on AA, Qwen3\.8 Max \(0902\) \(2026-09-02\) on slopalytics/);
	});
});

describe("importAaEvals on a key the catalog left out", () => {
	it("leaves out its eval rows and keeps the other release's", () => {
		const flash: Who = {
			id: "f1a50000-0000-0000-0000-000000001214",
			slug: FLASH,
		};
		const flash1017: Who = {
			id: "f1a50000-0000-0000-0000-000000001017",
			slug: FLASH_1017,
		};
		const { rows, skips } = run({
			models: [modelRecord({ who: flash }), modelRecord({ who: flash1017 })],
			evalPages: evalPagesOf({ who: flash }, { who: flash1017 }),
			byFamily: catalogOf(...merge(SEPTEMBER).models.map((m) => m.family)),
		});
		expect(new Set(rows.map((r) => r.family))).toEqual(new Set([FLASH_1017]));
		expect([...skips.families]).toEqual([FLASH]);
	});
});
