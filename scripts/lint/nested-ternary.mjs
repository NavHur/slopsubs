// Oxlint JS plugin rule `nesting/no-indirect-nested-ternary`: reports a ternary nested
// anywhere inside another ternary except directly as a branch, which the built-in
// eslint/no-nested-ternary already covers.

function hasUnreportedTernaryAncestor(node) {
	for (let parent = node.parent; parent; parent = parent.parent) {
		if (parent.type !== "ConditionalExpression") continue;
		// Direct branches are already covered by eslint/no-nested-ternary.
		return parent.consequent !== node && parent.alternate !== node;
	}
	return false;
}

const noIndirectNestedTernary = {
	meta: {
		type: "suggestion",
		docs: {
			description:
				"Disallow nested ternaries not covered by the built-in branch rule.",
		},
		schema: [],
	},
	create(context) {
		return {
			ConditionalExpression(node) {
				if (!hasUnreportedTernaryAncestor(node)) return;
				context.report({
					node,
					message: "Do not nest ternary expressions.",
				});
			},
		};
	},
};

export default {
	meta: { name: "nesting" },
	rules: { "no-indirect-nested-ternary": noIndirectNestedTernary },
};
