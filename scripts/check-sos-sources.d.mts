// Types for the parts of check-sos-sources.mjs the tests use.
export function significant(written: string): string;
export function numbersOn(html: string): Set<string>;
export function published(written: string, numbers: Set<string>): boolean;
export function candidates(html: string, known?: Set<string>): { written: string; context: string }[];
export function registryFiles(dir?: string): string[];
