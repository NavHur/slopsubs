// Keeps a data refresh from turning component tests off: docs/adr/0002-component-tests-read-a-frozen-fixture.md

const MESSAGE = "Supply the required models and costs through a fixture.";
const CONDITIONAL = new Set<unknown>(["skipIf", "runIf"]);

const TEST_FUNCTIONS = new Set<unknown>(["it", "test", "describe", "suite"]);

type Literal = string | number | boolean | null;
type Expression = {
	type: string;
	name?: string;
	value?: Literal;
	expression?: Expression;
	expressions?: unknown[];
	quasis?: { value: { cooked: string } }[];
};
type Member = { computed: boolean; property: Expression };
type Declarator = {
	id: {
		type: string;
		properties?: { type: string; computed: boolean; key: Expression }[];
	};
	init: Expression | null;
};
type Context = {
	report: (problem: { node: Expression; message: string }) => void;
};

/** The name a key spells out in the source; a computed variable spells none. */
function staticName(key: Expression, computed: boolean): Literal | undefined {
	if (!computed) return key.name ?? key.value;
	// `as const`, `satisfies`, `!` and parentheses wrap the key they spell.
	if (key.expression) return staticName(key.expression, true);
	if (key.type === "TemplateLiteral" && key.expressions?.length === 0)
		return key.quasis?.[0]?.value.cooked;
	return key.value;
}

function check(context: Context, key: Expression, computed: boolean) {
	if (CONDITIONAL.has(staticName(key, computed)))
		context.report({ node: key, message: MESSAGE });
}

function checkDestructuring(context: Context, { id, init }: Declarator) {
	if (!TEST_FUNCTIONS.has(init?.name)) return;
	for (const property of id.properties ?? [])
		if (property.type === "Property")
			check(context, property.key, property.computed);
}

const rule = {
	create(context: Context) {
		return {
			MemberExpression({ computed, property }: Member) {
				check(context, property, computed);
			},
			VariableDeclarator(declarator: Declarator) {
				checkDestructuring(context, declarator);
			},
		};
	},
};

const plugin = {
	meta: { name: "fixtures" },
	rules: { "no-conditional-skip": rule },
};
export default plugin;
