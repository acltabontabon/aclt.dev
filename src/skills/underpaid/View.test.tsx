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
const result = () => host.querySelector("div[data-verdict]")?.textContent;

it("says what the difference means, with figures that add up and a raise against the salary", () => {
  mount();
  expect(result()).toContain("₱52,981");
  expect(result()).toContain("the published industry average");
  type("30000");
  expect(result()).toContain("₱22,981");
  expect(result()).toContain("a month below the published industry average");
  expect(result()).toContain("43.4% below");
  expect(result()).toContain("76.6% raise would match it");
  click("Another uncomfortable fact");
  expect(field().value).toBe("30,000");
  type("52980.51");
  expect(result()).toContain("Exactly");
  type("52980.50");
  expect(result()).toContain("Right around");
  expect(result()).toContain("₱0.01 below");
  type("120000");
  expect(result()).toContain("above");
  expect(result()).not.toContain("raise");
  expect(localStorage.getItem(STORE_KEY)).toBeNull();
});

it("follows a raise without touching the real salary, the saved one or the URL", () => {
  mount();
  type("45000");
  click("+10%");
  expect(field("Proposed").value).toBe("49,500");
  expect(host.textContent).toContain("still to go ₱3,481");
  expect(host.textContent).toContain("What actually survives?");
  type("20", "Percentage");
  expect(field("Proposed").value).toBe("54,000");
  expect(host.textContent).toContain("past the average by ₱1,019");
  expect(result()).toContain("₱7,981");
  click("a year");
  expect(field().value).toBe("540,000");
  expect(field("Proposed").value).toBe("648,000");
  click("Remember on this device");
  const snapshot = localStorage.getItem(STORE_KEY)!;
  expect(JSON.parse(snapshot)).toMatchObject({ amount: "45,000", per: "year", enteredPer: "month" });
  expect(host.textContent).toContain("Remembered on this device");
  click("Around the world");
  const atlas = () => [...host.querySelectorAll("section ol")].pop()?.textContent;
  const before = atlas();
  click("Purchasing power");
  expect(atlas()).not.toEqual(before);
  expect(host.textContent).toMatch(/At purchasing power, [\d.]+×/);
  click("My market");
  click("Back to reality");
  expect(field("Proposed").value).toBe("");
  expect(localStorage.getItem(STORE_KEY)).toBe(snapshot);
  expect(location.href).not.toMatch(/45000|49500|540000/);
  click("Forget it");
  expect(field().value).toBe("");
  expect(localStorage.getItem(STORE_KEY)).toBeNull();
});

it("matches an annual median exactly even when a month has fractional cents", () => {
  mount("software engineer us");
  type("120000");
  click("a month");
  click("Match the median");
  expect(field("Proposed").value).toBe("11,331.67");
  expect(host.textContent).toContain("Exactly the median");
  expect(host.textContent).not.toContain("Match the median");
  click("a year");
  expect(field("Proposed").value).toBe("135,980");
  expect(host.textContent).toContain("Exactly the median");
});

it("keeps conflicting currency labels and malformed separators out of calculations", () => {
  mount("software engineer us");
  for (const value of ["₱45000", "45,", "45,0", "45,00"]) {
    type(value);
    expect(field().getAttribute("aria-invalid")).toBe("true");
    expect(host.textContent).not.toContain("Remember on this device");
  }
  type("45000");
  type("45,0000");
  expect(field().value).toBe("450,000");
});

it("matches the published figure in one step", () => {
  mount();
  type("45000");
  click("Match the average");
  expect(host.textContent).toContain("Exactly the average");
  expect(field().value).toBe("45,000");
});

it("only compares industry-only jobs after selection, with exact source metadata", () => {
  mount("electrical engineer ph");
  type("45000");
  expect(result()).toBeUndefined();
  expect(host.textContent).toContain("Which industry is your employer in?");
  const row = host.querySelector<HTMLButtonElement>("section[aria-labelledby] button[aria-pressed]")!;
  act(() => row.click());
  expect(result()).toContain("industry average");
  const receipts = host.querySelector("details")!;
  act(() => {
    receipts.open = true;
  });
  expect(receipts.textContent).toContain("2151");
  expect(receipts.textContent).toContain("Published directly as a monthly figure");
  expect(field().value).toBe("45,000");
});

it("leaves missing markets unpriced, and allows explicit foreign or related choices", () => {
  mount("qa tester ph");
  type("40000");
  expect(result()).toBeUndefined();
  expect(host.textContent).toContain("recruitment platform");
  click("1US");
  expect(result()).toContain("United States’ national median, converted at");
  expect(field().value).toBe("40,000");
  select("Occupation", "senior soft");
  expect(host.textContent).toContain("has no figure of its own here");
  expect(host.textContent).toContain("The closest match, not your exact job");
  expect(field().value).toBe("40,000");
  click("Industries");
  click("Publishing");
  expect(result()).toContain("₱26,180");
  expect(result()).toContain("39.6% below");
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
  click("Use its estimated gross");
  expect(host.textContent).toContain("Estimated basic pay");
  expect(localStorage.getItem(STORE_KEY)).toBeNull();
  click("Remember on this device");
  click("Forget it");
  expect(localStorage.getItem(CAPITALISM_KEY)).toBe(original);
});

it("uses gross pay to the cent and lets the keyboard move only the hypothetical", () => {
  localStorage.setItem(CAPITALISM_KEY, JSON.stringify({ mode: "gross", amount: "45,123.45" }));
  mount();
  expect(field().value).toBe("45,123.45");
  expect(host.textContent).toContain("from /capitalism");
  act(() => {
    field("Try a gross").dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }));
  });
  expect(field("Proposed").value).not.toBe("");
  expect(field().value).toBe("45,123.45");
  act(() => {
    field("Try a gross").dispatchEvent(new KeyboardEvent("keydown", { key: "Home", bubbles: true }));
  });
  expect(field("Proposed").value).toBe("");
  act(() => {
    field("Try a gross").dispatchEvent(new KeyboardEvent("keydown", { key: "End", bubbles: true }));
  });
  expect(host.textContent).toContain("Exactly the average");
  expect(localStorage.getItem(STORE_KEY)).toBeNull();
});

it("does not silently price an unknown command as software development", () => {
  mount("deep sea diver ph");
  expect(result()).toBeUndefined();
  expect(host.textContent).toContain("No published pay here for “deep sea diver”");
  expect(host.textContent).not.toContain("Software developer");
  select("Occupation", "accountant");
  expect(result()).toContain("the published industry average");
});

it("asks which job was meant instead of picking one", () => {
  mount("writer ph");
  expect(result()).toBeUndefined();
  expect(host.textContent).toContain("Did you mean this?");
  click("Waiter");
  expect(result()).toContain("the published industry average");
  expect(host.textContent).not.toContain("Did you mean");
  act(() => root.unmount());
  root = createRoot(host);
  mount("engineer ph");
  expect(result()).toBeUndefined();
  expect(host.textContent).toContain("“Engineer” could be a few jobs here. Which one?");
  click("Civil engineer");
  expect(result()).toContain("the published industry average");
});

it("knows the names a survey itself uses from the ones it doesn't", () => {
  // the Philippine survey counts waiters as service crew; the American one doesn't
  mount("service crew ph");
  expect(host.textContent).not.toContain("has no figure of its own");
  act(() => root.unmount());
  root = createRoot(host);
  mount("service crew us");
  expect(host.textContent).toContain("“Service crew” has no figure of its own here. The closest benchmark is Waiters and Waitresses");
});
