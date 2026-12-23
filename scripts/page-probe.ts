// Page-side probe, run via addInitScript before React loads. The functions
// are serialized as source: each may use only itself, its listed helpers, globals.

export type ProbeStats = {
	commits: number;
	/** Renders per component name, mounts included. */
	renders: Record<string, number>;
	scrollEvents: number;
	/** Calls to getBoundingClientRect, each a possible forced layout. */
	rectReads: number;
	/** Calls to getComputedStyle, each a possible forced style recalc. */
	styleReads: number;
};

declare global {
	interface Window {
		renderProbe?: { stats: ProbeStats; reset: () => void };
	}
}

/** A React fiber, as far as the probe reads it. */
type Fiber = {
	tag: number;
	flags: number;
	/** A component fiber holds a function or object with these names. */
	type: {
		displayName?: string;
		name?: string;
		render?: { name?: string };
	} | null;
	child: Fiber | null;
	sibling: Fiber | null;
	alternate: Fiber | null;
};

function zeroed(): ProbeStats {
	return {
		commits: 0,
		renders: {},
		scrollEvents: 0,
		rectReads: 0,
		styleReads: 0,
	};
}

/** Counts each call that reads layout or style. */
function patchLayoutReads(stats: ProbeStats) {
	const descriptor:
		| TypedPropertyDescriptor<(this: Element) => DOMRect>
		| undefined = Object.getOwnPropertyDescriptor(
		Element.prototype,
		"getBoundingClientRect",
	);
	const measure = descriptor?.value;
	if (!measure) {
		throw new Error(
			"Element.prototype.getBoundingClientRect is not a function",
		);
	}
	Element.prototype.getBoundingClientRect = function (this: Element) {
		stats.rectReads++;
		return measure.call(this);
	};
	const style = window.getComputedStyle.bind(window);
	window.getComputedStyle = (element, pseudo) => {
		stats.styleReads++;
		return style(element, pseudo);
	};
}

/** Counts layout reads and scroll events, and exposes `window.renderProbe`. */
function installInstrumentation() {
	const stats = zeroed();
	function reset() {
		Object.assign(stats, zeroed());
	}
	window.renderProbe = { stats, reset };
	patchLayoutReads(stats);
	window.addEventListener("scroll", () => stats.scrollEvents++, {
		capture: true,
		passive: true,
	});
}

/** The component's name, from the type React keeps on its fiber. */
function fiberName({ type }: Fiber) {
	const names = [type?.displayName, type?.name, type?.render?.name];
	return names.find(Boolean) ?? "?";
}

/** Whether a function, class, forwardRef or simple-memo fiber ran in this commit. */
function renderedIn(fiber: Fiber, mounted: boolean) {
	/** React's PerformedWork flag: the component ran in this commit. */
	const PERFORMED_WORK = 1;
	const isComponent = [0, 1, 11, 15].includes(fiber.tag);
	return isComponent && (mounted || (fiber.flags & PERFORMED_WORK) !== 0);
}

/**
 * React DevTools' walk: a subtree whose child pointer is unchanged bailed
 * out, so nothing in it rendered.
 */
function countFibers(stats: ProbeStats, next: Fiber, prev: Fiber | null) {
	if (renderedIn(next, prev === null)) {
		const name = fiberName(next);
		stats.renders[name] = (stats.renders[name] ?? 0) + 1;
	}
	if (prev !== null && next.child === prev.child) return;
	for (let child = next.child; child; child = child.sibling) {
		countFibers(stats, child, prev && child.alternate);
	}
}

/** Counts each commit's rendered components through the DevTools hook. */
function installRenderCounter() {
	const stats = window.renderProbe?.stats;
	if (!stats) throw new Error("No probe to count renders into");
	Object.assign(window, {
		__REACT_DEVTOOLS_GLOBAL_HOOK__: {
			supportsFiber: true,
			renderers: new Map(),
			inject: () => 1,
			checkDCE: () => undefined,
			onScheduleFiberRoot: () => undefined,
			onCommitFiberUnmount: () => undefined,
			onPostCommitFiberRoot: () => undefined,
			onCommitFiberRoot: (_id: number, root: { current: Fiber }) => {
				stats.commits++;
				countFibers(stats, root.current, root.current.alternate);
			},
		},
	});
}

/** An init script for `addInitScript`. */
export type ProbeScript = { content: string };

/** Any function, to serialize it. */
type Serializable = (...args: never[]) => void;

/** Declares each helper, then calls each setup, as soon as the script loads. */
function scriptOf(
	helpers: readonly Serializable[],
	setups: readonly (() => void)[],
): ProbeScript {
	const declared = helpers.map((fn) => fn.toString()).join("\n");
	const called = setups.map((fn) => `(${fn.toString()})();`).join("\n");
	return { content: `${declared}\n${called}` };
}

const LAYOUT_HELPERS = [zeroed, patchLayoutReads];

/** Init script for a page whose probe counts renders. */
export const countedProbe = scriptOf(
	[...LAYOUT_HELPERS, fiberName, renderedIn, countFibers],
	[installInstrumentation, installRenderCounter],
);

/** Init script for a page that only counts layout reads and scrolls. */
export const uncountedProbe = scriptOf(LAYOUT_HELPERS, [
	installInstrumentation,
]);
