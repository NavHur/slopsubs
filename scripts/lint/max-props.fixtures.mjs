// Fixture table for max-props: each form renders a component with `n` application-defined
// props. max-props.test.ts writes every form at the limit (ok/) and one above it (bad/).

const names = (n, prefix = "p") =>
	Array.from({ length: n }, (_, index) => `${prefix}${index + 1}`);
const members = (list) => list.map((name) => `${name}: string`).join("; ");
const split = (n) => [names(4, "base"), names(n - 4)];
const svelte = (script) =>
	`<script lang="ts">\n${script}\n</script>\n\n<p>component</p>\n`;
const astro = (frontmatter) => `---\n${frontmatter}\n---\n\n<p>component</p>\n`;
const IMPORT_REACT = `import React, { forwardRef, memo, type ComponentProps, type FC } from 'react'`;

// Forms whose count must reach the limit; max-props.test.ts expects 0 reports at n=8, 1 at n=9.
export const boundaryForms = {
	"react-function-destructured.tsx": (n) =>
		`export function Card({ ${names(n).join(", ")} }: Record<string, string>) {\n  return <div>{p1}</div>\n}\n`,
	"react-function-type-literal.tsx": (n) =>
		`export function Card(props: { ${members(names(n))} }) {\n  return <div>{props.p1}</div>\n}\n`,
	"react-function-interface.tsx": (n) =>
		`interface CardProps { ${members(names(n))} }\nexport default function Card(props: CardProps) {\n  return <div>{props.p1}</div>\n}\n`,
	"react-default-exported-interface.tsx": (n) =>
		`export default interface CardProps { ${members(names(n))} }\nexport function Card(props: CardProps) {\n  return <div>{props.p1}</div>\n}\n`,
	"react-type-alias.tsx": (n) =>
		`export type CardProps = { ${members(names(n))} }\nexport function Card(props: CardProps) {\n  return <div>{props.p1}</div>\n}\n`,
	"react-intersection.tsx": (n) => {
		const [base, own] = split(n);
		return `${IMPORT_REACT}\ninterface Base { ${members(base)} }\ntype CardProps = Base & { ${members(own)} } & ComponentProps<'button'>\nexport function Card(props: CardProps) {\n  return <button {...props} />\n}\n`;
	},
	"react-interface-extends.tsx": (n) => {
		const [base, own] = split(n);
		return `${IMPORT_REACT}\ninterface Base { ${members(base)} }\ninterface CardProps extends Base, ComponentProps<'div'> { ${members(own)} }\nexport function Card(props: CardProps) {\n  return <div {...props} />\n}\n`;
	},
	"react-interface-extends-readonly.tsx": (n) =>
		`interface Base { ${members(names(n))} }\ninterface CardProps extends Readonly<Base> {}\nexport const Card = (props: CardProps) => <div>{props.p1}</div>\n`,
	"react-interface-extends-local-readonly.tsx": (n) =>
		`interface Readonly { ${members(names(n))} }\ninterface CardProps extends Readonly {}\nexport const Card = (props: CardProps) => <div>{props.p1}</div>\n`,
	"react-interface-extends-partial.tsx": (n) =>
		`interface Base { ${members(names(n))} }\ninterface CardProps extends Partial<Base> {}\nexport const Card = (props: CardProps) => <div>{props.p1}</div>\n`,
	"react-interface-extends-required.tsx": (n) =>
		`interface Base { ${members(names(n))} }\ninterface CardProps extends Required<Base> {}\nexport const Card = (props: CardProps) => <div>{props.p1}</div>\n`,
	"react-declaration-merging.tsx": (n) => {
		const [base, own] = split(n);
		return `interface CardProps { ${members(base)} }\ninterface CardProps { ${members(own)} }\nexport function Card(props: CardProps) {\n  return <div>{props.p1}</div>\n}\n`;
	},
	"react-union.tsx": (n) =>
		`type CardProps = { kind: 'short' } | { ${members(names(n))} }\nexport function Card(props: CardProps) {\n  return <div>{props.kind}</div>\n}\n`,
	"react-readonly.tsx": (n) =>
		`interface CardProps { ${members(names(n))} }\nexport function Card(props: Readonly<CardProps>) {\n  return <div>{props.p1}</div>\n}\n`,
	"react-default-param.tsx": (n) =>
		`export function Card({ ${names(n).join(", ")} } = {} as Record<string, string>) {\n  return <div>{p1}</div>\n}\n`,
	"react-arrow.tsx": (n) =>
		`export const Card = ({ ${names(n).join(", ")} }: Record<string, string>) => <div>{p1}</div>\n`,
	"react-function-expression.tsx": (n) =>
		`export const Card = function ({ ${names(n).join(", ")} }: Record<string, string>) {\n  return <div>{p1}</div>\n}\n`,
	"react-memo.tsx": (n) =>
		`${IMPORT_REACT}\ninterface CardProps { ${members(names(n))} }\nexport const Card = memo((props: CardProps) => <div>{props.p1}</div>)\n`,
	"react-memo-type-argument.tsx": (n) =>
		`${IMPORT_REACT}\ninterface CardProps { ${members(names(n))} }\nexport const Card = memo<CardProps>((props) => <div>{props.p1}</div>)\n`,
	"react-memo-fc.tsx": (n) =>
		`${IMPORT_REACT}\ninterface CardProps { ${members(names(n))} }\nexport const Card = memo<FC<CardProps>>(() => <div />)\n`,
	"react-memo-qualified-fc.tsx": (n) =>
		`${IMPORT_REACT}\ninterface CardProps { ${members(names(n))} }\nexport const Card = memo<React.FC<CardProps>>(() => <div />)\n`,
	"react-memo-local-fc.tsx": (n) =>
		`import { memo } from 'react'\ntype FC = { ${members(names(n))} }\nexport const Card = memo<FC>(props => <div>{props.p1}</div>)`,
	"react-memo-local-callable-fc.tsx": (n) =>
		`import { memo } from 'react'\ntype FC<T> = (props: { ${members(names(n))} }) => T\nexport const Card = memo<FC<string>>(props => <div>{props.p1}</div>)`,
	"react-memo-fc-alias.tsx": (n) =>
		`${IMPORT_REACT}\ninterface CardProps { ${members(names(n))} }\ntype Renderer = FC<CardProps>\nexport const Card = memo<Renderer>(props => <div>{props.p1}</div>)`,
	"react-memo-fc-inheritance.tsx": (n) =>
		`${IMPORT_REACT}\ninterface CardProps { ${members(names(n))} }\ninterface Renderer extends FC<CardProps> {}\nexport const Card = memo<Renderer>(props => <div>{props.p1}</div>)`,
	"react-memo-qualified-fc-alias.tsx": (n) =>
		`${IMPORT_REACT}\ninterface CardProps { ${members(names(n))} }\ntype Renderer = React.FC<CardProps>\nexport const Card = memo<Renderer>(props => <div>{props.p1}</div>)`,
	"react-contextual-fc-alias.tsx": (n) =>
		`${IMPORT_REACT}\ninterface CardProps { ${members(names(n))} }\ntype Renderer = FC<CardProps>\nexport const Card: Renderer = props => <div>{props.p1}</div>`,
	"react-contextual-qualified-fc-alias.tsx": (n) =>
		`${IMPORT_REACT}\ninterface CardProps { ${members(names(n))} }\ntype Renderer = React.FC<CardProps>\nexport const Card: Renderer = props => <div>{props.p1}</div>`,
	"react-contextual-qualified-fc-inheritance.tsx": (n) =>
		`${IMPORT_REACT}\ninterface CardProps { ${members(names(n))} }\ninterface Renderer extends React.FC<CardProps> {}\nexport const Card: Renderer = props => <div>{props.p1}</div>`,
	"react-memo-intersection-fc-first.tsx": (n) =>
		`${IMPORT_REACT}\ntype Small = { p1: string }\ntype Big = { ${members(names(n))} }\ntype Renderer = FC<Small> & ((props: Big) => React.ReactNode)\nexport const Card = memo<Renderer>(() => null)`,
	"react-binding-intersection-fc-first.tsx": (n) =>
		`${IMPORT_REACT}\ntype Small = { p1: string }\ntype Big = { ${members(names(n))} }\ntype Renderer = FC<Small> & ((props: Big) => React.ReactNode)\nexport const Card: Renderer = () => null`,
	"react-memo-intersection-signature-first.tsx": (n) =>
		`${IMPORT_REACT}\ntype Small = { p1: string }\ntype Big = { ${members(names(n))} }\ntype Renderer = ((props: Big) => React.ReactNode) & FC<Small>\nexport const Card = memo<Renderer>(() => null)`,
	"react-binding-intersection-signature-first.tsx": (n) =>
		`${IMPORT_REACT}\ntype Small = { p1: string }\ntype Big = { ${members(names(n))} }\ntype Renderer = ((props: Big) => React.ReactNode) & FC<Small>\nexport const Card: Renderer = () => null`,
	"react-memo-inherited-overload.tsx": (n) =>
		`${IMPORT_REACT}\ninterface Renderer extends FC<{ ${members(names(n))} }> { (props: { p1: string }): React.ReactNode }\nexport const Card = memo<Renderer>(() => null)`,
	"react-memo-imported-fc-alias.tsx": (n) =>
		`import { memo, type FC as Render } from "react"\ntype Renderer = Render<{ ${members(names(n))} }>\nexport const Card = memo<Renderer>(() => null)`,
	"react-namespace-fc-inheritance.tsx": (n) =>
		`import type * as R from "react"\ninterface Renderer extends R.FC<{ ${members(names(n))} }> {}\nexport const Card: Renderer = () => null`,
	"react-memo-callable-type.tsx": (n) =>
		`${IMPORT_REACT}\ntype Renderer = { (props: { ${members(names(n))} }): React.ReactNode; label?: string }\nexport const Card = memo<Renderer>(props => <div>{props.p1}</div>)\n`,
	"react-memo-function-type.tsx": (n) =>
		`${IMPORT_REACT}\ntype Renderer = (props: { ${members(names(n))} }) => React.ReactNode\nexport const Card = memo<Renderer>(props => <div>{props.p1}</div>)\n`,
	"react-memo-callable-interface.tsx": (n) =>
		`${IMPORT_REACT}\ninterface Renderer { (props: { ${members(names(n))} }): React.ReactNode; label?: string }\nexport const Card = memo<Renderer>(props => <div>{props.p1}</div>)\n`,
	"react-memo-callable-alias.tsx": (n) =>
		`${IMPORT_REACT}\ntype Render = (props: { ${members(names(n))} }) => React.ReactNode\ntype Renderer = Render & { label?: string }\nexport const Card = memo<Renderer>(props => <div>{props.p1}</div>)\n`,
	"react-memo-callable-inheritance.tsx": (n) =>
		`${IMPORT_REACT}\ninterface Render { (props: { ${members(names(n))} }): React.ReactNode }\ninterface Renderer extends Render { label?: string }\nexport const Card = memo<Renderer>(props => <div>{props.p1}</div>)\n`,
	"react-memo-larger-binding.tsx": (n) =>
		`${IMPORT_REACT}\ninterface Small { p1: string }\ninterface Big extends Small { ${members(names(n).slice(1))} }\nexport const Card: FC<Big> = memo<Small>(props => <div>{props.p1}</div>)\n`,
	"react-memo-larger-wrapper.tsx": (n) =>
		`${IMPORT_REACT}\ninterface Small { p1: string }\ninterface Big extends Small { ${names(
			n,
		)
			.slice(1)
			.map((name) => `${name}?: string`)
			.join(
				"; ",
			)} }\nexport const Card: FC<Small> = memo<Big>(props => <div>{props.p1}</div>)\n`,
	"react-memo-larger-satisfies.tsx": (n) =>
		`${IMPORT_REACT}\ninterface Small { p1: string }\ninterface Big extends Small { ${members(names(n).slice(1))} }\nexport const Card = memo<Small>(props => <div>{props.p1}</div>) satisfies FC<Big>\n`,
	"react-memo-quoted-alias.tsx": (n) =>
		`import { "memo" as reactMemo } from 'react'\ninterface CardProps { ${members(names(n))} }\nexport const Card = reactMemo((props: CardProps) => <div>{props.p1}</div>)\n`,
	"react-memo-alias.tsx": (n) =>
		`import { memo as reactMemo } from 'react'\ninterface CardProps { ${members(names(n))} }\nexport const Card = reactMemo((props: CardProps) => <div>{props.p1}</div>)\n`,
	"react-forward-ref-alias.tsx": (n) =>
		`import { forwardRef as reactForwardRef } from 'react'\ninterface CardProps { ${members(names(n))} }\nexport const Card = reactForwardRef<HTMLDivElement, CardProps>((props, ref) => <div ref={ref}>{props.p1}</div>)\n`,
	"react-forward-ref.tsx": (n) =>
		`${IMPORT_REACT}\ninterface CardProps { ${members(names(n))} }\nexport const Card = forwardRef<HTMLDivElement, CardProps>((props, ref) => <div ref={ref}>{props.p1}</div>)\n`,
	"react-memo-forward-ref.tsx": (n) =>
		`${IMPORT_REACT}\nexport const Card = React.memo(React.forwardRef(function Card({ ${names(n).join(", ")} }: Record<string, string>, ref: React.Ref<HTMLDivElement>) {\n  return <div ref={ref}>{p1}</div>\n}))\n`,
	"react-fc.tsx": (n) =>
		`${IMPORT_REACT}\ninterface CardProps { ${members(names(n))} }\nexport const Card: FC<CardProps> = (props) => <div>{props.p1}</div>\n`,
	"react-function-annotation.tsx": (n) =>
		`${IMPORT_REACT}\ninterface CardProps { ${members(names(n))} }\nexport const Card: (props: CardProps) => React.ReactNode = (props) => <div>{props.p1}</div>\n`,
	"react-callable-annotation.tsx": (n) =>
		`${IMPORT_REACT}\ninterface CardProps { ${members(names(n))} }\ntype Renderer = (props: CardProps) => React.ReactNode\nexport const Card: Renderer = (props) => <div>{props.p1}</div>\n`,
	"react-satisfies-function-type.tsx": (n) =>
		`${IMPORT_REACT}\ninterface CardProps { ${members(names(n))} }\nexport const Card = ((props) => <div>{props.p1}</div>) satisfies ((props: CardProps) => React.ReactNode)\n`,
	"react-satisfies-typed.tsx": (n) =>
		`${IMPORT_REACT}\ninterface CardProps { ${members(names(n))} }\nexport const Card = ((props: CardProps) => <div>{props.p1}</div>) satisfies FC<CardProps>\n`,
	"react-satisfies-contextual.tsx": (n) =>
		`${IMPORT_REACT}\ninterface CardProps { ${members(names(n))} }\nexport const Card = ((props) => <div>{props.p1}</div>) satisfies FC<CardProps>\n`,
	"react-rest-forwarded.tsx": (n) =>
		`${IMPORT_REACT}\ntype CardProps = ComponentProps<'button'> & { ${members(names(n))} }\nexport function Card({ ${names(n).join(", ")}, ...rest }: CardProps) {\n  return <button {...rest}>{p1}</button>\n}\n`,
	"svelte5-destructured.svelte": (n) =>
		svelte(
			`  let { ${names(n).join(", ")}, ...rest }: Record<string, string> = $props()`,
		),
	"svelte5-interface.svelte": (n) =>
		svelte(
			`  interface Props { ${members(names(n))} }\n  let props: Props = $props()`,
		),
	"svelte5-intersection.svelte": (n) => {
		const [base, own] = split(n);
		return svelte(
			`  import type { HTMLButtonAttributes } from 'svelte/elements'\n  type Base = { ${members(base)} }\n  type Props = Base & HTMLButtonAttributes & { ${members(own)} }\n  let { base1, ...rest }: Props = $props()`,
		);
	},
	"svelte4-export-let.svelte": (n) =>
		svelte(
			names(n)
				.map((name) => `  export let ${name}: string`)
				.join("\n"),
		),
	"astro-interface.astro": (n) =>
		astro(
			`interface Props { ${members(names(n))} }\nconst { p1 } = Astro.props`,
		),
	"astro-type-alias.astro": (n) => {
		const [base, own] = split(n);
		return astro(
			`import type { HTMLAttributes } from 'astro/types'\ntype Base = { ${members(base)} }\ntype Props = Base & HTMLAttributes<'a'> & { ${members(own)} }\nconst { base1 } = Astro.props`,
		);
	},
};

// Shapes the rule must never report, written once each into ok/.
export const neverReported = {
	"model.ts": "export interface FC<T> { value: T }",
	"unrelated-namespace-fc.tsx": `import { memo } from 'react'\nimport type * as Models from './model'\ntype Data = { ${members(names(9))} }\ninterface Props extends Models.FC<Data> {}\nexport const Card = memo<Props>(props => <div>{props.value.p1}</div>)`,
	"unrelated-named-fc.tsx": `import { memo } from 'react'\nimport type { FC } from './model'\ntype Data = { ${members(names(9))} }\ninterface Props extends FC<Data> {}\nexport const Card = memo<Props>(props => <div>{props.value.p1}</div>)`,
	"react-memo-no-props-callable.tsx": `${IMPORT_REACT}\ntype Renderer = (() => React.ReactNode) & Partial<{ ${members(names(9))} }>\nexport const Card = memo<Renderer>(() => null)`,
	"external-props-only.tsx": `${IMPORT_REACT}\nexport function Button(props: ComponentProps<'button'>) {\n  return <button {...props} />\n}\n`,
	"external-utility-heritage.tsx": `import type { Base } from './external'\ninterface CardProps extends Readonly<Base> {}\nexport const Card = (props: CardProps) => <div {...props} />\n`,
	"aliased-readonly-heritage.tsx": `import type { Readonly as ExternalReadonly } from './external'\ninterface Base { ${members(names(12))} }\ninterface CardProps extends ExternalReadonly<Base> {}\nexport const Card = (props: CardProps) => <div {...props} />\n`,
	"unused-utility-import.tsx": `import type { Required } from './external'\ntype Other = Required<{ p1: string }>\nexport const Card = (props: { p1: string }) => <div>{props.p1}</div>\n`,
	"shadowed-canonical-memo.tsx": `import { forwardRef as memo } from 'react'\ninterface CardProps { ${members(names(9))} }\nexport function build(memo: (callback: (props: CardProps) => string) => string) { const Card = memo((props: CardProps) => props.p1); return Card; }\n`,
	"shadowed-canonical-forward-ref.tsx": `import { memo as forwardRef } from 'react'\ninterface CardProps { ${members(names(9))} }\nexport function build(forwardRef: (callback: (props: CardProps) => string) => string) { const Card = forwardRef((props: CardProps) => props.p1); return Card; }\n`,
	"unrelated-canonical-import.tsx": `import { memo } from './helpers'\ninterface CardProps { ${members(names(9))} }\nexport const Card = memo((props: CardProps) => props.p1)\n`,
	"shadowed-react-alias.tsx": `import { memo as reactMemo } from 'react'\ninterface CardProps { ${members(names(9))} }\nexport function build(reactMemo: (callback: (props: CardProps) => string) => string) { const Card = reactMemo((props: CardProps) => props.p1); return Card; }\n`,
	"react-memo-component-statics.tsx": `${IMPORT_REACT}\ntype Renderer = { (props: { p1: string }): React.ReactNode; ${names(
		9,
		"x",
	)
		.map((name) => `${name}?: string`)
		.join(
			"; ",
		)} }\nexport const Card = memo<Renderer>((props: { p1: string }) => <div>{props.p1}</div>)\n`,
	"unrelated-import-alias.tsx": `import { memo as otherMemo } from './helpers'\ninterface CardProps { ${members(names(12))} }\nexport const Card = otherMemo((props: CardProps) => <div>{props.p1}</div>)\n`,
	"lowercase-function.tsx": `export function helper({ ${names(12).join(", ")} }: Record<string, string>) {\n  return p1\n}\n`,
	"plain-module.ts": `export function Factory({ ${names(12).join(", ")} }: Record<string, string>) {\n  return p1\n}\n`,
	"pascal-non-function.tsx": `export const Config = { ${names(12)
		.map((name) => `${name}: 1`)
		.join(", ")} }\n`,
	"svelte5-rest-only.svelte": svelte(
		`  import type { HTMLAttributes } from 'svelte/elements'\n  let { ...rest }: HTMLAttributes<HTMLDivElement> = $props()`,
	),
	"astro-client-script.astro": `---\nconst { p1 } = Astro.props\n---\n\n<p>{p1}</p>\n<script>\n  interface Props { ${members(names(12))} }\n  export const value: Props | undefined = undefined\n</script>\n`,
	"svelte5-module-script-props.svelte": `<script lang="ts" module>\n  export interface Props { ${members(names(12))} }\n</script>\n\n<script lang="ts">\n  let props: Props = $props()\n</script>\n\n<p>{props.p1}</p>\n`,
	"astro-no-props.astro": astro(
		`type Other = { ${members(names(12))} }\nconst value: Other | undefined = undefined`,
	),
};

// Imported names that must be disambiguated where a component uses them.
export const aliasRequired = {
	"imported-readonly-heritage.tsx": `import type { Readonly } from './external'\ninterface Base { ${members(names(12))} }\ninterface CardProps extends Readonly<Base> {}\nexport const Card = (props: CardProps) => <div {...props} />\n`,
	"imported-partial.tsx": `import type { Partial } from './external'\ninterface Base { ${members(names(8))} }\nexport const Card = (props: Partial<Base>) => <div {...props} />\n`,
	"imported-required-heritage.tsx": `import type { Required } from './external'\ninterface CardProps extends Required {}\nexport const Card = (props: CardProps) => <div {...props} />\n`,
};
