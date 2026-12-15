// Types for the parts of schema.mjs the tests use.
export const MARKETS: Record<string, string>;
export const PLAUSIBLE_YEAR: Record<string, [number, number]>;
export function problems(data: unknown, options: { occupations: Set<string> }): string[];
