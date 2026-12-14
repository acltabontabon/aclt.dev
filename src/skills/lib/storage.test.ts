import { expect, it, vi } from "vitest";
import { read, write } from "./storage";

it("keeps the application usable when the browser denies storage", () => {
  const denied = () => { throw new Error("Storage blocked"); };
  vi.stubGlobal("localStorage", { getItem: denied, setItem: denied, removeItem: denied });
  try {
    expect(read("test", "default", String)).toBe("default");
    expect(write("test", true)).toBe(false);
    expect(write("test", undefined)).toBe(false);
  } finally {
    vi.unstubAllGlobals();
  }
});

it("notifies open tools of a local deletion without broadcasting the stored value", () => {
  const dispatchEvent = vi.fn();
  const removeItem = vi.fn();
  vi.stubGlobal("window", { dispatchEvent });
  vi.stubGlobal("localStorage", { getItem: () => "private", removeItem });
  vi.stubGlobal("StorageEvent", class {
    constructor(type: string, values: StorageEventInit) { Object.assign(this, { type }, values); }
  });
  try {
    expect(write("test", undefined)).toBe(true);
    expect(removeItem).toHaveBeenCalledWith("test");
    expect(dispatchEvent).toHaveBeenCalledWith({ type: "storage", key: "test", newValue: null });
  } finally {
    vi.unstubAllGlobals();
  }
});
