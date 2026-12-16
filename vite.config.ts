import { defineConfig, lazyPlugins } from "vite-plus";

// The pre-commit hook sets VP_FAST_LINT=1 so lint skips type information and
// finishes in a second or two; pre-push and CI run the type-aware lint.
const fastLint = process.env.VP_FAST_LINT === "1";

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
			"src/data/*.json",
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
		// Stands in for Biome's recommended set: oxlint's correctness category,
		// plus the recommended Biome rules it files under other categories.
		plugins: ["oxc", "typescript", "unicorn", "react", "jsx-a11y", "import"],
		categories: { correctness: "error" },
		// The a11y rules read these wrappers as the elements they render, so a
		// call site's own attributes (tabIndex, handlers) are still checked.
		settings: {
			"jsx-a11y": {
				components: { FocusablePoint: "g", LabelledGroupSvg: "svg" },
			},
		},
		jsPlugins: [
			{ name: "vite-plus", specifier: "vite-plus/oxlint-plugin" },
			{ name: "pbp", specifier: "@navhur/oxlint-rules/cognitive-complexity" },
			{ name: "props", specifier: "@navhur/oxlint-rules/max-props" },
			{
				name: "nested-conditional",
				specifier: "@navhur/oxlint-rules/nested-ternary",
			},
		],
		rules: {
			complexity: ["error", { max: 18 }],
			"pbp/cognitive-complexity": ["error", { max: 6 }],
			"props/max-props": ["error", { max: 8 }],
			// Also a conditional inside a callback inside a conditional.
			"nested-conditional/no-nested-ternary": [
				"error",
				{ acrossFunctions: true },
			],
			"vite-plus/prefer-vite-plus-imports": "error",
			eqeqeq: "error",
			"no-var": "error",
			"prefer-const": "error",
			"no-param-reassign": "error",
			"no-self-compare": "error",
			"no-useless-constructor": "error",
			"jsx-a11y/no-aria-hidden-on-focusable": "error",
			"react/button-has-type": "error",
			"react/no-array-index-key": "error",
			"react/no-danger": "error",
			"react/rules-of-hooks": "error",
			"typescript/no-explicit-any": "error",
			"typescript/no-inferrable-types": "error",
			"unicorn/prefer-node-protocol": "error",
		},
		overrides: [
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
		],
		ignorePatterns: ["src/routeTree.gen.ts", "src/data/*.json"],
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
					filter: ({ path }) => !path.includes("?"),
				},
			}),
			viteReact(),
		];
	}),
});

export default config;
