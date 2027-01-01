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
	expressions?: Expression[];
	operator?: string;
	left?: Expression;
	right?: Expression;
	quasis?: { value: { cooked: string } }[];
};
type Member = { computed: boolean; property: Expression };
type Pattern = {
	type: string;
	properties?: { type: string; computed: boolean; key: Expression }[];
};
type Declarator = { id: Pattern; init: Expression | null };
type Assignment = { left: Pattern; right: Expression };
type Context = {
	report: (problem: { node: Expression; message: string }) => void;
};

/** Joins statically spelled parts; undefined if any part is not. */
function joinStatic(parts: (Literal | undefined)[]) {
	return parts.includes(undefined) ? undefined : parts.join("");
}

function templateName({ quasis = [], expressions = [] }: Expression) {
	return joinStatic(
		quasis.flatMap(({ value }, index) => [
			value.cooked,
			...expressions.slice(index, index + 1).map(spelledName),
		]),
	);
}

function spelledName(key: Expression): Literal | undefined {
	return staticName(key, true);
}

/** The name a key spells out in the source; a computed variable spells none. */
function staticName(key: Expression, computed: boolean): Literal | undefined {
	if (!computed) return key.name ?? key.value;
	// `as const`, `satisfies`, `!` and parentheses wrap the key they spell.
	if (key.expression) return staticName(key.expression, true);
	if (key.type === "TemplateLiteral") return templateName(key);
	if (key.operator === "+" && key.left && key.right)
		return joinStatic([key.left, key.right].map(spelledName));
	return key.value;
}

function check(context: Context, key: Expression, computed: boolean) {
	if (CONDITIONAL.has(staticName(key, computed)))
		context.report({ node: key, message: MESSAGE });
}

function checkDestructuring(
	context: Context,
	pattern: Pattern,
	source: Expression | null,
) {
	if (!TEST_FUNCTIONS.has(source?.name)) return;
	for (const property of pattern.properties ?? [])
		if (property.type === "Property")
			check(context, property.key, property.computed);
}

const rule = {
	create(context: Context) {
		return {
			MemberExpression({ computed, property }: Member) {
				check(context, property, computed);
			},
			VariableDeclarator({ id, init }: Declarator) {
				checkDestructuring(context, id, init);
			},
			AssignmentExpression({ left, right }: Assignment) {
				checkDestructuring(context, left, right);
			},
		};
	},
};

const plugin = {
	meta: { name: "fixtures" },
	rules: { "no-conditional-skip": rule },
};
export default plugin;
