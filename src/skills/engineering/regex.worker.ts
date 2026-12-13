/**
 * Runs a visitor's regex in a worker, so catastrophic backtracking freezes
 * this thread, not the page. The page terminates it after a second.
 */
import { collect, type MatchResult } from "./regex-core";

export interface RegexRequest {
  id: number;
  pattern: string;
  flags: string;
  text: string;
}

export type RegexResponse = { id: number; ok: true; result: MatchResult; ms: number } | { id: number; ok: false; error: string };

const scope = self as unknown as {
  onmessage: ((event: MessageEvent<RegexRequest>) => void) | null;
  postMessage: (message: RegexResponse) => void;
};

scope.onmessage = (event) => {
  const { id, pattern, flags, text } = event.data;
  const started = performance.now();
  try {
    const result = collect(pattern, flags, text);
    scope.postMessage({ id, ok: true, result, ms: performance.now() - started });
  } catch (e) {
    scope.postMessage({ id, ok: false, error: (e as Error).message });
  }
};
