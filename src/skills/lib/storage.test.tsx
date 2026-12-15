// @vitest-environment jsdom
import { act, StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { removeStored, useStored } from "./storage";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

it("synchronizes open tools in one terminal, without replaying writes or affecting unrelated keys", async () => {
  const host = document.createElement("div");
  const root = createRoot(host);
  const writes = vi.spyOn(Storage.prototype, "setItem");
  function Tool({ name }: { name: string }) {
    const [n, set] = useStored<number>(name, 0, (v) => typeof v === "number" ? v : undefined);
    return <button onClick={() => { set((v) => v + 1); set((v) => v + 1); }}>{n}</button>;
  }
  try {
    act(() => root.render(<StrictMode><Tool name="same" /><Tool name="same" /><Tool name="other" /></StrictMode>));
    await act(async () => host.querySelector("button")!.click());
    expect(host.textContent).toBe("220");
    expect(writes).toHaveBeenCalledTimes(2);
    act(() => removeStored("same"));
    expect(host.textContent).toBe("000");
  } finally {
    act(() => root.unmount());
    writes.mockRestore();
    localStorage.clear();
  }
});
