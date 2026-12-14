// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it } from "vitest";
import { usePageHistory } from "./navigation";
import { EMPTY, reducer } from "./session";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

it("keeps typed input out of browser history and restores the original block on Back", async () => {
  const root = createRoot(document.createElement("div"));
  let current: ReturnType<typeof usePageHistory>;
  function Probe() {
    current = usePageHistory("/");
    return null;
  }
  await act(async () => root.render(<Probe />));
  try {
    const [, navigate] = current!;
    act(() => navigate("/focus", { state: { input: "private prompt" } }));
    const [focus] = current!;
    expect(focus.state?.input).toBe("private prompt");
    expect(location.pathname).toBe("/focus");
    expect(JSON.stringify(history.state)).not.toContain("private prompt");
    act(() => navigate("/focus", { state: {} }));
    expect(current![0].key).not.toBe(focus.key);
    await act(async () => {
      const back = new Promise((resolve) => window.addEventListener("popstate", resolve, { once: true }));
      history.back();
      await back;
    });
    expect(current![0].key).toBe(focus.key);
    expect(current![0].state?.input).toBeUndefined();
    const length = history.length;
    act(() => navigate("/", { state: { bare: true }, replace: true }));
    expect(history.length).toBe(length);
    expect(current![0].state?.bare).toBe(true);
    expect(() => navigate("//example.org", { state: {} })).toThrow();
  } finally {
    await act(async () => root.unmount());
    history.replaceState(null, "", "/");
  }
});

it("clears command recall and per-input counters along with the transcript", () => {
  const state = { ...EMPTY, history: ["private"], counts: { private: 1 }, entity: "habi" };
  expect(reducer(state, { type: "reset", blocks: [] })).toEqual(EMPTY);
});
