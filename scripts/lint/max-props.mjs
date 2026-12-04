// Oxlint JS plugin rule `max-props`: at most `max` (default 8) application-defined
// props per UI component. Canonical source: fleet cop10 props-rule; max-props.mjs is
// generated from this file by build.mjs, so edit here.
//
// Counted forms, one report per component:
// - React (.tsx/.jsx): a PascalCase function declaration, or a PascalCase const bound to
// an arrow/function expression, optionally wrapped in memo/forwardRef.
// - Svelte 5 (.svelte): `let { ... } = $props()`, or `let props: Props = $props()`.
// - Svelte 4 (.svelte): every `export let` declarator in the instance script.
// - Astro (.astro): `interface Props` or `type Props` in a frontmatter that reads Astro.props.
//
// Oxlint lints each .svelte/.astro <script> block as its own program, so a type declared
// in another block (a Svelte module script) is not seen, and counts as external.
//
// A component's count is the larger of its destructured names (a rest element excluded)
// and the members of its props type as far as this file declares them: type literals,
// local interfaces and type aliases, intersections (summed), unions (largest part),
// local `extends`, and Readonly/Partial/Required. Imported and library types such as
// ComponentProps<'button'> contribute nothing, so forwarded props are not counted.

const DEFAULT_MAXIMUM = 8;
const COMPONENT_NAME = /^[A-Z]/;
const MEMBER_TYPES = new Set(["TSPropertySignature", "TSMethodSignature"]);
const PASS_THROUGH_UTILITIES = new Set(["Readonly", "Partial", "Required"]);
const COMPONENT_TYPE_NAMES = new Set(["FC", "FunctionComponent", "VFC"]);
const MEMO = "memo";
const FORWARD_REF = "forwardRef";
// forwardRef<Ref, Props>: the props type is the second type argument.
const FORWARD_REF_PROPS_ARGUMENT = 1;

function configuredMaximum(context) {
	const [options] = context.options;
	if (typeof options !== "object" || options === null || Array.isArray(options))
		return DEFAULT_MAXIMUM;
	return typeof options.max === "number" ? options.max : DEFAULT_MAXIMUM;
}

function sum(values) {
	return values.reduce((total, value) => total + value, 0);
}

// The name a type or callee reference ends in: `React.FC` -> `FC`.
function lastSegment(node) {
	if (node?.type === "Identifier") return node.name;
	if (node?.type === "TSQualifiedName") return node.right.name;
	if (node?.type === "MemberExpression" && !node.computed)
		return lastSegment(node.property);
	return "";
}

function collectTypes(program) {
	const types = new Map();
	for (const statement of program.body) {
		const declaration =
			statement.type === "ExportNamedDeclaration"
				? statement.declaration
				: statement;
		if (
			declaration?.type !== "TSInterfaceDeclaration" &&
			declaration?.type !== "TSTypeAliasDeclaration"
		)
			continue;
		const merged = types.get(declaration.id.name) ?? [];
		types.set(declaration.id.name, [...merged, declaration]);
	}
	return types;
}

function countMembers(members) {
	return members.filter((member) => MEMBER_TYPES.has(member.type)).length;
}

function countType(type, types, seen) {
	switch (type?.type) {
		case "TSTypeLiteral":
			return countMembers(type.members);
		case "TSIntersectionType":
			return sum(type.types.map((part) => countType(part, types, seen)));
		case "TSUnionType":
			return Math.max(
				0,
				...type.types.map((part) => countType(part, types, seen)),
			);
		case "TSParenthesizedType":
			return countType(type.typeAnnotation, types, seen);
		case "TSTypeReference":
			return countReference(type, types, seen);
		default:
			return 0;
	}
}

function countReference(reference, types, seen) {
	if (reference.typeName.type !== "Identifier") return 0;
	const name = reference.typeName.name;
	if (PASS_THROUGH_UTILITIES.has(name))
		return countType(reference.typeArguments?.params[0], types, seen);
	return countNamed(name, types, seen);
}

function countNamed(name, types, seen) {
	const declarations = types.get(name);
	if (declarations === undefined || seen.has(name)) return 0;
	const inner = new Set(seen).add(name);
	return sum(
		declarations.map((declaration) =>
			countDeclaration(declaration, types, inner),
		),
	);
}

function countDeclaration(declaration, types, seen) {
	if (declaration.type === "TSTypeAliasDeclaration")
		return countType(declaration.typeAnnotation, types, seen);
	const inherited = declaration.extends.map((heritage) =>
		heritage.expression.type === "Identifier"
			? countNamed(heritage.expression.name, types, seen)
			: 0,
	);
	return countMembers(declaration.body.body) + sum(inherited);
}

// The binding a parameter or declarator id names, past a default value.
function bindingOf(param) {
	return param?.type === "AssignmentPattern" ? param.left : param;
}

function destructuredCount(param) {
	const binding = bindingOf(param);
	if (binding?.type !== "ObjectPattern") return 0;
	return binding.properties.filter((property) => property.type === "Property")
		.length;
}

function annotationOf(param) {
	const binding = bindingOf(param);
	if (binding === undefined || binding.type === "TSParameterProperty")
		return undefined;
	return binding.typeAnnotation?.typeAnnotation;
}

function bindingCount(binding, hint, types) {
	const typed = Math.max(
		countType(annotationOf(binding), types, new Set()),
		countType(hint, types, new Set()),
	);
	return Math.max(destructuredCount(binding), typed);
}

function wrappedComponent(call) {
	const callee = lastSegment(call.callee);
	if (callee !== MEMO && callee !== FORWARD_REF) return undefined;
	const [first] = call.arguments;
	const inner =
		first === undefined || first.type === "SpreadElement"
			? undefined
			: componentOf(first);
	if (inner === undefined) return undefined;
	const ownHint =
		callee === FORWARD_REF
			? call.typeArguments?.params[FORWARD_REF_PROPS_ARGUMENT]
			: undefined;
	return { fn: inner.fn, propsTypeHint: inner.propsTypeHint ?? ownHint };
}

function componentOf(expression) {
	switch (expression?.type) {
		case "ArrowFunctionExpression":
		case "FunctionExpression":
			return { fn: expression, propsTypeHint: undefined };
		case "CallExpression":
			return wrappedComponent(expression);
		default:
			return undefined;
	}
}

// `const Foo: FC<Props> = ...` declares the props type on the binding.
function componentTypeArgument(id) {
	const annotation = id.typeAnnotation?.typeAnnotation;
	if (annotation?.type !== "TSTypeReference") return undefined;
	if (!COMPONENT_TYPE_NAMES.has(lastSegment(annotation.typeName)))
		return undefined;
	return annotation.typeArguments?.params[0];
}

function checkFunctionDeclaration(reporter, node) {
	if (node.id === null || !COMPONENT_NAME.test(node.id.name)) return;
	reporter.check(
		node.id,
		node.id.name,
		bindingCount(node.params[0], undefined, reporter.types),
	);
}

function checkComponentDeclarator(reporter, node) {
	if (node.id.type !== "Identifier" || !COMPONENT_NAME.test(node.id.name))
		return;
	const component = componentOf(node.init);
	if (component === undefined) return;
	const hint = component.propsTypeHint ?? componentTypeArgument(node.id);
	reporter.check(
		node.id,
		node.id.name,
		bindingCount(component.fn.params[0], hint, reporter.types),
	);
}

function reactVisitor(reporter) {
	return {
		FunctionDeclaration: (node) => checkFunctionDeclaration(reporter, node),
		VariableDeclarator: (node) => checkComponentDeclarator(reporter, node),
	};
}

function isRunesProps(node) {
	return (
		node.init?.type === "CallExpression" &&
		lastSegment(node.init.callee) === "$props"
	);
}

function exportedLets(program) {
	return program.body.flatMap((statement) => {
		if (statement.type !== "ExportNamedDeclaration") return [];
		const declaration = statement.declaration;
		return declaration?.type === "VariableDeclaration" &&
			declaration.kind === "let"
			? declaration.declarations
			: [];
	});
}

function svelteVisitor(reporter, name) {
	return {
		"Program:exit"(program) {
			const lets = exportedLets(program);
			const [first] = lets;
			if (first !== undefined) reporter.check(first, name, lets.length);
		},
		VariableDeclarator(node) {
			if (isRunesProps(node))
				reporter.check(
					node,
					name,
					bindingCount(node.id, undefined, reporter.types),
				);
		},
	};
}

function isAstroProps(node) {
	return (
		node.object.type === "Identifier" &&
		node.object.name === "Astro" &&
		lastSegment(node) === "props"
	);
}

// Oxlint lints the frontmatter and each client <script> as separate programs; only the
// frontmatter can read Astro.props, so a `Props` type elsewhere is not the component's.
function astroVisitor(reporter, name) {
	let readsProps = false;
	return {
		MemberExpression(node) {
			readsProps ||= isAstroProps(node);
		},
		"Program:exit"() {
			const [first] = reporter.types.get("Props") ?? [];
			const frontmatter = readsProps;
			readsProps = false;
			if (first === undefined || !frontmatter) return;
			reporter.check(
				first,
				name,
				countNamed("Props", reporter.types, new Set()),
			);
		},
	};
}

function componentFileName(filename) {
	return filename.split(/[\\/]/).pop() ?? filename;
}

function visitorFor(filename, reporter) {
	const name = componentFileName(filename);
	if (/\.[jt]sx$/.test(filename)) return reactVisitor(reporter);
	if (filename.endsWith(".svelte")) return svelteVisitor(reporter, name);
	if (filename.endsWith(".astro")) return astroVisitor(reporter, name);
	return {};
}

const maxProps = {
	meta: {
		type: "suggestion",
		docs: {
			description: "Limit the application-defined props of each UI component.",
		},
		schema: [
			{
				type: "object",
				properties: { max: { type: "integer", minimum: 0 } },
				additionalProperties: false,
			},
		],
	},
	create(context) {
		const max = configuredMaximum(context);
		const reporter = {
			types: new Map(),
			check(node, name, count) {
				if (count <= max) return;
				context.report({
					node,
					message: `Component \`${name}\` has ${count} application-defined props, above the limit of ${max}.`,
				});
			},
		};
		return {
			Program(program) {
				reporter.types = collectTypes(program);
			},
			...visitorFor(context.filename, reporter),
		};
	},
};

const plugin = {
	meta: { name: "props" },
	rules: { "max-props": maxProps },
};
export default plugin;
export { maxProps };
