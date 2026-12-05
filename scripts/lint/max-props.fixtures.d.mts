// Forms that render a component with `n` application-defined props.
export declare const boundaryForms: Record<string, (n: number) => string>;
// Component sources max-props must never report.
export declare const neverReported: Record<string, string>;
// Component sources that must ask the author to alias a utility import.
export declare const aliasRequired: Record<string, string>;
