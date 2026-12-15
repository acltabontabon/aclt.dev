export const RETAIN_HOURS: number;
export const MAX_BYTES: number;
export const SAFE_NAME: RegExp;
export function referencesIn(text: string): string[];
export function cleanHistory(raw: unknown): Record<string, { live: string; bytes: number }>;
export function plan(options: {
  current: Record<string, number>;
  previous: Record<string, { live: string; bytes: number }>;
  crawled?: Record<string, number>;
  now: number;
  retainMs?: number;
  maxBytes?: number;
}): { keep: { name: string; live: string; bytes: number }[]; history: { version: 1; assets: Record<string, { live: string; bytes: number }> } };
export function retain(origin: string, dist?: string): Promise<void>;
