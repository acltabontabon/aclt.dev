import { expect, it } from "vitest";
import { minutesIn } from "./length";

it("reads a length the way people say it", () => {
  const said: [string, number | undefined][] = [
    ["25", 25],
    ["25m", 25],
    ["25 min", 25],
    ["set a timer for 10 minutes", 10],
    ["1 hour", 60],
    ["an hour", 60],
    ["1h30", 90],
    ["1h 30m", 90],
    ["1.5 hours", 90],
    ["an hour and a half", 90],
    ["half an hour", 30],
    ["half-hour", 30],
    ["quarter of an hour", 15],
    ["isang oras", 60],
    ["90 seconds", 2],
    ["20 seconds", 1],
    ["999", 999],
    ["0", 0],
    ["", undefined],
    ["break", undefined],
    ["my thesis", undefined],
  ];
  for (const [text, minutes] of said) expect(minutesIn(text), text).toBe(minutes);
});
