import webPreset, {
	browserPreset,
	reactPreset,
	testPreset,
	typeAwareRules,
} from "@navhur/oxlint-rules/web-preset";
import { defineConfig, lazyPlugins, type Plugin } from "vite-plus";

// The pre-commit hook sets VP_FAST_LINT=1 so lint skips type information and
// finishes in a second or two; pre-push and CI run the type-aware lint.
const fastLint = process.env.VP_FAST_LINT === "1";

// The one component test that stays on the shipped data (docs/adr/0002).
const SHIPPED_DATA_TSX = "src/components/chart/InteractivePlot.test.tsx";

// Matches the resolved file, so every spelling of an import gets the fixture.
const frozenData: Plugin = {
	name: "slopsubs:frozen-data",
	enforce: "pre",
	async resolveId(source, importer) {
		const resolved = await this.resolve(source, importer);
		const shipped = /\/src\/data\/(chart-benchmarks|plans)\.json$/;
		if (!resolved || !shipped.test(resolved.id)) return null;
		return resolved.id.replace(shipped, "/src/data/fixture/$1.json");
	},
};

const config = defineConfig({
	// The pre-commit hook formats and lint-fixes the staged files.
	staged: { "*": "vp check --fix" },
	fmt: {
		useTabs: true,
		printWidth: 80,
		sortImports: {
			internalPattern: ["#/"],
			newlinesBetween: false,
			partitionByNewline: true,
		},
		ignorePatterns: [
			"src/routeTree.gen.ts",
			"src/styles.css",
			"src/data/**/*.json",
			"research/**",
			"measurements/**",
			"*.md",
			".cta.json",
			"package.json",
			"tsconfig.json",
			"tsr.config.json",
			"wrangler.jsonc",
		],
	},
	lint: {
		extends: [
			webPreset,
			reactPreset,
			testPreset,
			// Only src/ ships to visitors, not scripts/ or what the checks inject.
			browserPreset({
				files: ["src/**"],
				excludeFiles: [
					"src/**/*{Fixture,Fixtures,-fixtures}.{ts,tsx}",
					"src/domain/{aa-test-pages,test-ids,test-points}.ts",
					"src/components/{pinSteps,testPlan}.ts",
					"src/components/chart/{markupOpacity,stubChartSize}.ts",
				],
			}),
		],
		settings: {
			"jsx-a11y": {
				components: { FocusablePoint: "g", LabelledGroupSvg: "svg" },
			},
		},
		rules: fastLint ? {} : typeAwareRules,
		jsPlugins: [
			{ name: "fixtures", specifier: "./scripts/lint/no-conditional-skip.ts" },
		],
		overrides: [
			{
				// Helper files too, so that none can export an alias of a guard.
				files: ["src/**/*.{ts,tsx}"],
				excludeFiles: ["src/**/*.test.ts"],
				rules: { "fixtures/no-conditional-skip": "error" },
			},
			{
				// Keep the generated dataset schemas out of the client bundle.
				// The import scripts and data tests validate those files.
				files: [
					"src/components/**",
					"src/routes/**",
					"src/lib/**",
					"src/data/index.ts",
					"src/domain/**",
				],
				rules: {
					"no-restricted-imports": [
						"error",
						{
							patterns: [
								{
									group: ["#/domain/model", "**/domain/model*", "./model*"],
									allowTypeImports: true,
									message:
										"Import types only: the schemas stay out of the client.",
								},
							],
						},
					],
				},
			},
			{
				// The import side of src/domain parses with the schemas and never ships.
				files: [
					"src/domain/{model,catalog,aa-site,aa-evals,aa-eval-tokens,benchmark-import,leaderboards,pricing}.ts",
					"**/*.test.ts",
					"**/*.test.tsx",
				],
				rules: { "no-restricted-imports": "off" },
			},
			{
				// SVG lacks a native button. The chart root needs group semantics
				// to keep its interactive descendants reachable.
				files: ["src/components/chart/{FocusablePoint,LabelledGroupSvg}.tsx"],
				rules: { "design/native-semantics": "off" },
			},
		],
		ignorePatterns: ["src/routeTree.gen.ts", "src/data/**/*.json"],
		// typeCheck makes lint report TypeScript's compiler errors, so it is the
		// repository's only type check (skipped under VP_FAST_LINT=1).
		options: { typeAware: !fastLint, typeCheck: !fastLint },
	},
	run: {
		// Cached: a hit replays dist/. dist/ is left out of the inputs because Vite
		// lists it before emptying it, so a deleted dist/ restores from cache.
		tasks: {
			build: {
				command: "vp build",
				cache: { input: [{ auto: true }, "!dist/**"] },
			},
		},
	},
	resolve: { tsconfigPaths: true },
	test: {
		projects: [
			{
				extends: true,
				plugins: [frozenData],
				test: {
					name: "fixture-data",
					include: ["src/**/*.test.tsx"],
					exclude: [SHIPPED_DATA_TSX],
				},
			},
			{
				extends: true,
				test: {
					name: "shipped-data",
					include: [
						"src/**/*.test.ts",
						"scripts/**/*.test.ts",
						SHIPPED_DATA_TSX,
					],
				},
			},
		],
	},
	// Imported only when a command needs plugins, so lint, fmt, and staged skip
	// loading them.
	plugins: lazyPlugins(async () => {
		const [
			{ default: tailwindcss },
			{ tanstackStart },
			{ default: viteReact },
		] = await Promise.all([
			import("@tailwindcss/vite"),
			import("@tanstack/react-start/plugin/vite"),
			import("@vitejs/plugin-react"),
		]);
		return [
			tailwindcss(),
			// Every page is prerendered as static assets; query strings are view
			// state on one page, so the crawler skips them (they would loop).
			tanstackStart({
				prerender: {
					enabled: true,
					crawlLinks: true,
					// The host serves /plans from plans.html, but would send it on to
					// /plans/ if it were plans/index.html.
					autoSubfolderIndex: false,
					filter: ({ path }) => !path.includes("?"),
				},
			}),
			viteReact(),
		];
	}),
});

export default config;
