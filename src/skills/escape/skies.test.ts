import { describe, expect, it } from "vitest";
import { skyOf } from "./skies";
import { hazardOf } from "./weather/suitability";

const sky = (w: Parameters<typeof skyOf>[0]) => skyOf(w, hazardOf(w));

describe("the forecast, drawn on a date", () => {
  it("draws what the day deserves, hazards first", () => {
    expect(sky({ day: 1, code: 95, rain: 12 })).toBe("storm");
    expect(sky({ day: 1, rain: 80 })).toBe("pour");
    expect(sky({ day: 1, gusts: 70 })).toBe("wind");
    expect(sky({ day: 1, feelsMax: 44 })).toBe("heat");
    expect(sky({ day: 1, code: 61, rain: 3 })).toBe("rain");
    expect(sky({ day: 1, code: 3, rain: 6 })).toBe("rain");
  });

  it("leaves a dry day alone", () => {
    expect(sky({ day: 1, code: 1, rain: 0 })).toBeUndefined();
    expect(sky({ day: 1 })).toBeUndefined();
  });
});
