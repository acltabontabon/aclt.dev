/// <reference lib="webworker" />
import { analyze, buffers } from "./analyze";

/**
 * Big payloads are read here, off the page, so typing and scrolling never
 * wait for them. The text arrives by postMessage from the same tab and the
 * analysis goes back the same way, its arrays handed over rather than
 * copied. Nothing is fetched, stored or sent anywhere else.
 */
self.onmessage = (event: MessageEvent<{ id: number; text: string; plan: boolean }>) => {
  const { id, text, plan } = event.data;
  const analysis = analyze(text, plan);
  const transfer = [...new Set(buffers(analysis))];
  self.postMessage({ id, analysis }, transfer);
};
