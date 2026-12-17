import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { RealityArt } from "./RealityArt";

it("draws rice as sacks, and a fortune's worth as a bounded stack with its scale said", () => {
  const few = renderToStaticMarkup(<RealityArt picture={{ type: "sacks", kilos: 1_000 }} />);
  expect(few.match(/<rect/g)?.length).toBe(40);
  expect(few).toContain("40 × 25 kg");

  // a ₱1,000,000,000 salary's 13th month: about half a million sacks, which once froze the page
  const fortune = renderToStaticMarkup(<RealityArt picture={{ type: "sacks", kilos: 13_000_000 }} />);
  expect(fortune.match(/<rect/g)!.length).toBeLessThanOrEqual(120);
  expect(fortune).toContain("520,000 × 25 kg, one mark per 5,000");
});
