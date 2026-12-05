// Oxlint JS plugin rule `max-props`: at most `max` (default 8) application-defined
// props per UI component. Vendored from NavHur/fleet
// skills/pedro-best-practices/scripts/oxlint-plugin/max-props/ and carrying local fixes
// (ambient React, alias resolution, callable memo, anonymous default exports). A resync
// must port those fixes, not regenerate over them.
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
// and its props type members: type literals, module-scope interfaces and aliases,
// intersections (summed), unions (largest part), local `extends`, and Readonly/Partial/Required.
// Lookup ignores block-local types and shadowing. Imported and library types such as
// ComponentProps<'button'> contribute nothing, so forwarded props are not counted.

const DEFAULT_MAXIMUM = 8;
const COMPONENT_NAME = /^[A-Z]/;
const EXPORT_DECLARATIONS = new Set([
	"ExportNamedDeclaration",
	"ExportDefaultDeclaration",
]);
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

function moduleDeclaration(statement) {
	return EXPORT_DECLARATIONS.has(statement.type)
		? statement.declaration
		: statement;
}

function importedTypes(program) {
	const imports = new Map();
	for (const node of program.body) {
		const statement = moduleDeclaration(node);
		switch (statement?.type) {
			case "TSImportEqualsDeclaration":
				imports.set(statement.id.name, {
					source: statement.moduleReference.expression?.value,
					specifier: statement,
				});
				break;
			case "ImportDeclaration":
				for (const specifier of statement.specifiers)
					imports.set(specifier.local.name, {
						source: statement.source.value,
						specifier,
					});
				break;
		}
	}
	return imports;
}

function collectTypes(program) {
	const types = new Map();
	for (const statement of program.body) {
		const declaration = moduleDeclaration(statement);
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

function countType(type, reporter, seen) {
	switch (type?.type) {
		case "TSTypeLiteral":
			return countMembers(type.members);
		case "TSIntersectionType":
			return sum(type.types.map((part) => countType(part, reporter, seen)));
		case "TSUnionType":
			return Math.max(
				0,
				...type.types.map((part) => countType(part, reporter, seen)),
			);
		case "TSParenthesizedType":
			return countType(type.typeAnnotation, reporter, seen);
		case "TSTypeReference":
			return countReference(type.typeName, type.typeArguments, reporter, seen);
		default:
			return 0;
	}
}

function countReference(typeName, typeArguments, reporter, seen) {
	if (typeName.type !== "Identifier") return 0;
	const name = typeName.name;
	if (!PASS_THROUGH_UTILITIES.has(name) || reporter.types.has(name))
		return countNamed(name, reporter, seen);
	if (reporter.imports.has(name)) {
		reporter.reportAmbiguousUtility(typeName);
		return 0;
	}
	return countType(typeArguments?.params[0], reporter, seen);
}

function countNamed(name, reporter, seen) {
	const declarations = reporter.types.get(name);
	if (declarations === undefined || seen.has(name)) return 0;
	const inner = new Set(seen).add(name);
	return sum(
		declarations.map((declaration) =>
			countDeclaration(declaration, reporter, inner),
		),
	);
}

function countDeclaration(declaration, reporter, seen) {
	if (declaration.type === "TSTypeAliasDeclaration")
		return countType(declaration.typeAnnotation, reporter, seen);
	const inherited = declaration.extends.map((heritage) =>
		countReference(heritage.expression, heritage.typeArguments, reporter, seen),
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

function bindingCount(binding, hints, reporter) {
	const typed = Math.max(
		countType(annotationOf(binding), reporter, new Set()),
		...hints.map((hint) => countType(hint, reporter, new Set())),
	);
	return Math.max(destructuredCount(binding), typed);
}

function wrapperName(callee, sourceCode) {
	const name = lastSegment(callee);
	if (callee.type !== "Identifier") return name;
	const reference = sourceCode
		.getScope(callee)
		.references.find((reference) => reference.identifier === callee);
	const definition = reference?.resolved?.defs[0];
	if (definition === undefined) return name;
	if (
		definition.type !== "ImportBinding" ||
		definition.parent?.source.value !== "react" ||
		definition.node.type !== "ImportSpecifier"
	)
		return "";
	const imported = definition.node.imported;
	return imported?.type === "Literal" ? imported.value : lastSegment(imported);
}

// A callable without props contributes an undefined hint; noncallable types contribute none.
function signaturePropsHints(members) {
	return members
		.filter((member) => member.type === "TSCallSignatureDeclaration")
		.map((signature) => annotationOf(signature.params[0]));
}

function componentPropsHints(type, reporter, seen = new Set()) {
	switch (type?.type) {
		case "TSFunctionType":
			return [annotationOf(type.params[0])];
		case "TSParenthesizedType":
			return componentPropsHints(type.typeAnnotation, reporter, seen);
		case "TSTypeLiteral":
			return signaturePropsHints(type.members);
		case "TSIntersectionType":
			return type.types.flatMap((part) =>
				componentPropsHints(part, reporter, seen),
			);
		case "TSTypeReference":
			return referencePropsHints(
				type.typeName,
				type.typeArguments,
				reporter,
				seen,
			);
		default:
			return [];
	}
}

function reactImport(name, reporter) {
	if (name.type !== "Identifier") return undefined;
	const imported = reporter.imports.get(name.name);
	return imported?.source === "react" ? imported.specifier : undefined;
}

function qualifierOf(name) {
	if (name.type === "TSQualifiedName") return name.left;
	if (name.type === "MemberExpression" && !name.computed) return name.object;
	return undefined;
}

function isReactNamespace(qualifier, reporter) {
	if (qualifier.type !== "Identifier") return false;
	const namespace = reactImport(qualifier, reporter);
	switch (namespace?.type) {
		case "ImportNamespaceSpecifier":
		case "ImportDefaultSpecifier":
		case "TSImportEqualsDeclaration":
			return true;
		case "ImportSpecifier":
			if ((namespace.imported.name ?? namespace.imported.value) === "default")
				return true;
			break;
	}
	return qualifier.name === "React" && reporter.hasAmbientReact;
}

function shadowsAmbientReact(imported) {
	if (imported === undefined) return false;
	if (
		imported.source !== "react" ||
		imported.specifier.type !== "ImportSpecifier"
	)
		return true;
	const name =
		imported.specifier.imported.name ?? imported.specifier.imported.value;
	return name === "default" || name === "JSX";
}

function hasAmbientReact(program, imports) {
	return (
		!shadowsAmbientReact(imports.get("React")) &&
		!program.body.some((statement) => {
			const declaration = moduleDeclaration(statement);
			return (
				declaration?.type === "TSModuleDeclaration" &&
				declaration.id.type === "Identifier" &&
				declaration.id.name === "React"
			);
		})
	);
}

function isReactComponentType(name, reporter) {
	const qualifier = qualifierOf(name);
	if (qualifier !== undefined) {
		return (
			isReactNamespace(qualifier, reporter) &&
			COMPONENT_TYPE_NAMES.has(lastSegment(name))
		);
	}
	const specifier = reactImport(name, reporter);
	if (specifier?.type !== "ImportSpecifier") return false;
	return COMPONENT_TYPE_NAMES.has(
		specifier.imported.name ?? specifier.imported.value,
	);
}

function referencePropsHints(name, argumentsNode, reporter, seen) {
	if (name.type === "Identifier" && reporter.types.has(name.name))
		return namedPropsHints(name.name, reporter, seen);
	if (isReactComponentType(name, reporter)) return [argumentsNode?.params[0]];
	return [];
}

function namedPropsHints(name, reporter, seen) {
	if (seen.has(name)) return [];
	const inner = new Set(seen).add(name);
	return reporter.types
		.get(name)
		.flatMap((declaration) =>
			declarationPropsHints(declaration, reporter, inner),
		);
}

function declarationPropsHints(declaration, reporter, seen) {
	if (declaration.type === "TSTypeAliasDeclaration")
		return componentPropsHints(declaration.typeAnnotation, reporter, seen);
	return [
		...signaturePropsHints(declaration.body.body),
		...declaration.extends.flatMap((heritage) =>
			referencePropsHints(
				heritage.expression,
				heritage.typeArguments,
				reporter,
				seen,
			),
		),
	];
}

// Unknown component-type overloads retain the syntactic props hint.
function memoPropsHints(type, reporter) {
	const hints = componentPropsHints(type, reporter);
	return hints.length === 0 ? [type] : hints;
}

function withPropsTypeHints(component, hints) {
	if (component === undefined) return undefined;
	return {
		fn: component.fn,
		propsTypeHints: [...component.propsTypeHints, ...hints],
	};
}

function wrappedComponent(call, reporter) {
	const callee = wrapperName(call.callee, reporter.sourceCode);
	if (callee !== MEMO && callee !== FORWARD_REF) return undefined;
	const [first] = call.arguments;
	const inner =
		first === undefined || first.type === "SpreadElement"
			? undefined
			: componentOf(first, reporter);
	const args = call.typeArguments?.params;
	const hints =
		callee === FORWARD_REF
			? [args?.[FORWARD_REF_PROPS_ARGUMENT]]
			: memoPropsHints(args?.[0], reporter);
	return withPropsTypeHints(inner, hints);
}

function componentOf(expression, reporter) {
	switch (expression?.type) {
		case "ArrowFunctionExpression":
		case "FunctionExpression":
			return { fn: expression, propsTypeHints: [] };
		case "CallExpression":
			return wrappedComponent(expression, reporter);
		case "TSSatisfiesExpression":
			return withPropsTypeHints(
				componentOf(expression.expression, reporter),
				componentPropsHints(expression.typeAnnotation, reporter),
			);
		default:
			return undefined;
	}
}

function checkFunctionDeclaration(reporter, node) {
	if (node.id === null || !COMPONENT_NAME.test(node.id.name)) return;
	reporter.check(
		node.id,
		node.id.name,
		bindingCount(node.params[0], [], reporter),
	);
}

function checkComponentDeclarator(reporter, node) {
	if (node.id.type !== "Identifier" || !COMPONENT_NAME.test(node.id.name))
		return;
	const component = componentOf(node.init, reporter);
	if (component === undefined) return;
	const hints = [
		...component.propsTypeHints,
		...componentPropsHints(annotationOf(node.id), reporter),
	];
	reporter.check(
		node.id,
		node.id.name,
		bindingCount(component.fn.params[0], hints, reporter),
	);
}

// `export default function () {}`, `export default () => ...`, or a memo/forwardRef call
// has no binding to name, so it is named after its file like the Svelte/Astro components.
function checkDefaultExport(reporter, node, name) {
	const declaration = node.declaration;
	const component =
		declaration.type === "FunctionDeclaration"
			? { fn: declaration, propsTypeHints: [] }
			: componentOf(declaration, reporter);
	if (component === undefined || declaration.id) return;
	reporter.check(
		declaration,
		name,
		bindingCount(component.fn.params[0], component.propsTypeHints, reporter),
	);
}

function reactVisitor(reporter, name) {
	return {
		ExportDefaultDeclaration: (node) =>
			checkDefaultExport(reporter, node, name),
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
				reporter.check(node, name, bindingCount(node.id, [], reporter));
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
			reporter.check(first, name, countNamed("Props", reporter, new Set()));
		},
	};
}

function componentFileName(filename) {
	return filename.split(/[\\/]/).pop() ?? filename;
}

function visitorFor(filename, reporter) {
	const name = componentFileName(filename);
	if (/\.[jt]sx$/.test(filename)) return reactVisitor(reporter, name);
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
		const reportedUtilities = new WeakSet();
		const reporter = {
			types: new Map(),
			imports: new Map(),
			reportAmbiguousUtility(node) {
				if (reportedUtilities.has(node)) return;
				reportedUtilities.add(node);
				context.report({
					node,
					message: `Alias the import of \`${node.name}\` to distinguish it from the built-in utility type.`,
				});
			},
			sourceCode: context.sourceCode,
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
				reporter.imports = importedTypes(program);
				reporter.hasAmbientReact = hasAmbientReact(program, reporter.imports);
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
