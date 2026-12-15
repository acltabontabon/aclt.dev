// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it } from "vitest";
import { TerminalContext } from "@/terminal/context";
import { CAPITALISM_KEY, STORE_KEY } from "./state";
import View from "./View";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root;
let host: HTMLElement;
beforeEach(() => {
  localStorage.clear();
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

function mount(job = "software engineer ph") {
  act(() =>
    root.render(
      <TerminalContext.Provider value={{ hrefFor: () => "/privacy" } as never}>
        <View command="underpaid" args={[job]} />
      </TerminalContext.Provider>,
    ),
  );
}
function field(name = "Your gross") {
  return host.querySelector<HTMLInputElement>(`input[aria-label^="${name}"]`)!;
}
function type(text: string, name?: string) {
  const input = field(name);
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, text);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
}
function select(name: string, text: string) {
  const input = field(name);
  act(() => input.focus());
  type(text, name);
  act(() => {
    input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
  });
  act(() => input.blur());
}
function click(text: string) {
  const button = [...host.querySelectorAll("button")].find((b) => b.textContent?.startsWith(text));
  expect(button, text).toBeDefined();
  act(() => button!.click());
}
const result = () => host.querySelector("div[data-tone]")?.textContent;

it("shows published cents, ties, small gaps and raises with different denominators", () => {
  mount();
  expect(result()).toContain("₱52,980.51");
  type("30000");
  expect(result()).toContain("₱22,980.51");
  expect(result()).toContain("43.4% below");
  expect(result()).toContain("+76.6%");
  click("Another uncomfortable fact");
  expect(field().value).toBe("30,000");
  type("52980.51");
  expect(result()).toContain("Exactly");
  type("52980.50");
  expect(result()).toContain("₱0.01");
  expect(result()).toContain("<0.1% below");
  type("120000");
  expect(result()).toContain("above");
  expect(result()).not.toContain("raise");
  expect(localStorage.getItem(STORE_KEY)).toBeNull();
});

it("keeps a scenario out of the saved amount and the URL across lenses and periods", () => {
  mount();
  type("30000");
  click("Try a raise");
  expect(field("Proposed").value).toBe("33,000");
  type("20", "Percentage");
  expect(result()).toContain("₱16,980.51");
  expect(host.textContent).toContain("+₱72,000/yr");
  type("60000", "Proposed");
  expect(result()).toContain("above");
  click("a year");
  expect(field().value).toBe("360,000");
  expect(field("Proposed").value).toBe("720,000");
  click("Remember my salary");
  const snapshot = localStorage.getItem(STORE_KEY)!;
  expect(JSON.parse(snapshot)).toMatchObject({ amount: "30,000", per: "year", enteredPer: "month" });
  click("Around the world");
  click("United States");
  const converted = result();
  click("Purchasing power");
  expect(result()).not.toEqual(converted);
  expect(field().value).toBe("360,000");
  click("My market");
  click("Reset");
  expect(result()).toContain("₱275,766.12");
  expect(localStorage.getItem(STORE_KEY)).toBe(snapshot);
  expect(location.href).not.toMatch(/30000|60000|360000|720000/);
  click("Forget pay");
  expect(field().value).toBe("");
  expect(localStorage.getItem(STORE_KEY)).toBeNull();
});

it("only compares industry-only jobs after selection, with exact source metadata", () => {
  mount("electrical engineer ph");
  type("45000");
  expect(result()).toBeUndefined();
  const row = host.querySelector<HTMLButtonElement>("section[aria-labelledby] button[aria-pressed]")!;
  act(() => row.click());
  expect(result()).toContain("industry average");
  expect(host.querySelector("dl")?.textContent).toContain("2151");
  expect(field().value).toBe("45,000");
});

it("leaves missing markets unpriced, and allows explicit foreign or related choices", () => {
  mount("qa tester ph");
  type("40000");
  expect(result()).toBeUndefined();
  expect(host.textContent).toContain("recruitment platform");
  click("United States");
  expect(result()).toContain("United States");
  expect(field().value).toBe("40,000");
  select("Occupation", "senior soft");
  expect(host.textContent).toContain("No separate figure");
  expect(field().value).toBe("40,000");
  click("Industries");
  click("Publishing");
  expect(result()).toContain("₱26,180.05");
  expect(host.textContent).toContain("16.3%");
});

it("keeps original pay per currency and restores the last deliberate save", () => {
  localStorage.setItem(STORE_KEY, JSON.stringify({ occupation: "software-developer", market: "US", amount: "135,980", per: "year", remember: true }));
  mount("");
  expect(result()).toContain("Exactly");
  click("a month");
  expect(field().value).toBe("11,331.67");
  expect(result()).toContain("Exactly");
  select("Country", "phil");
  expect(field().value).toBe("");
  type("12345");
  select("Country", "usa");
  click("a year");
  expect(field().value).toBe("135,980");
  expect(localStorage.getItem(STORE_KEY)).not.toContain("12,345");
});

it("never applies net pay automatically or writes back to /capitalism", () => {
  const original = JSON.stringify({ mode: "net", amount: "35,000" });
  localStorage.setItem(CAPITALISM_KEY, original);
  mount();
  expect(field().value).toBe("");
  click("Use estimated gross");
  expect(host.textContent).toContain("Estimated basic pay");
  expect(localStorage.getItem(STORE_KEY)).toBeNull();
  click("Forget pay");
  expect(localStorage.getItem(CAPITALISM_KEY)).toBe(original);
});

it("uses gross pay to the cent and lets the keyboard move only the offer", () => {
  localStorage.setItem(CAPITALISM_KEY, JSON.stringify({ mode: "gross", amount: "45,123.45" }));
  mount();
  expect(field().value).toBe("45,123.45");
  expect(host.textContent).toContain("from /capitalism");
  act(() => {
    field("Try a gross").dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }));
  });
  expect(field("Proposed").value).not.toBe("45,123.45");
  expect(field().value).toBe("45,123.45");
  expect(localStorage.getItem(STORE_KEY)).toBeNull();
});

it("does not silently price an unknown command as software development", () => {
  mount("deep sea diver ph");
  expect(result()).toBeUndefined();
  expect(host.textContent).toContain("No matching occupation");
  select("Occupation", "accountant");
  expect(result()).toContain("Published industry average");
});
