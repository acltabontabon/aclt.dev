/// <reference lib="webworker" />
import { format, parse, summarize } from "./core";

/**
 * Big documents are parsed here, off the main thread, so the page stays
 * responsive. Only the formatted text and a summary come back; the payload
 * never leaves the browser.
 */
self.onmessage = (event: MessageEvent<{ id: number; text: string; indent: string }>) => {
  const { id, text, indent } = event.data;
  const started = performance.now();
  const result = parse(text);
  if (!result.ok) {
    self.postMessage({ id, ok: false, error: result.error, ms: performance.now() - started });
    return;
  }
  self.postMessage({
    id,
    ok: true,
    output: format(result.value, indent),
    summary: summarize(result.value),
    warnings: result.warnings.slice(0, 50),
    ms: performance.now() - started,
  });
};
