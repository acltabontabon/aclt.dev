import { expect, it } from "vitest";
import { FramePacer } from "./frame";

it.each([60, 90, 120, 144])("paces 30fps artwork on a %iHz display without accumulating drift", hz => {
  const pacer = new FramePacer();
  const ticks = Array.from({ length: hz * 10 }, (_, i) => Math.round(i * 10000 / hz) / 10);
  const paints = ticks.filter(time => pacer.due(time, 1000 / 30));
  expect(paints).toHaveLength(300);
  expect(paints.every((time, i) => Math.abs(time - i * 1000 / 30) < 1000 / hz)).toBe(true);
});

it("drops missed paints on resume and switches cadence without a burst", () => {
  const pacer = new FramePacer();
  expect(pacer.due(0, 100)).toBe(true);
  expect(pacer.due(50, 100)).toBe(false);
  expect(pacer.due(50, 20)).toBe(true);
  expect(pacer.due(5010, 20)).toBe(true);
  expect(pacer.due(5011, 20)).toBe(false);
  expect(pacer.due(5030, 20)).toBe(true);
});
