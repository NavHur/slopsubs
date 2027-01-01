// Keeps a data refresh from turning component tests off: docs/adr/0002-component-tests-read-a-frozen-fixture.md

const MESSAGE = "Supply the required models and costs through a fixture.";
const CONDITIONAL = new Set<unknown>(["skipIf", "runIf"]);

type Member = { property: { type: string; name?: string; value?: unknown } };
type Context = {
	report: (problem: { node: Member["property"]; message: string }) => void;
};

const rule = {
	create(context: Context) {
		return {
			MemberExpression({ property }: Member) {
				if (CONDITIONAL.has(property.name ?? property.value))
					context.report({ node: property, message: MESSAGE });
			},
		};
	},
};

const plugin = {
	meta: { name: "fixtures" },
	rules: { "no-conditional-skip": rule },
};
export default plugin;
