import { describe, expect, it } from "vitest";
import { clampCount, formatUuid, generate, inspectUuid, parseUuidArgs, uuidV4, uuidV7, uuidV7Batch, type RandomFill } from "./uuid-core";

const real: RandomFill = (bytes) => crypto.getRandomValues(bytes);
const zeros: RandomFill = (bytes) => bytes.fill(0);
const ones: RandomFill = (bytes) => bytes.fill(0xff);
const SHAPE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

describe("uuid", () => {
  it("formats 16 bytes with hyphens in the right places", () => {
    const bytes = Uint8Array.from({ length: 16 }, (_, i) => i);
    expect(formatUuid(bytes)).toBe("00010203-0405-0607-0809-0a0b0c0d0e0f");
  });

  it("v4 sets version 4 and the RFC variant whatever the random bytes are", () => {
    expect(uuidV4(zeros)).toBe("00000000-0000-4000-8000-000000000000");
    expect(uuidV4(ones)).toBe("ffffffff-ffff-4fff-bfff-ffffffffffff");
    for (let i = 0; i < 50; i++) {
      const id = uuidV4(real);
      expect(id).toMatch(SHAPE);
      expect(id[14]).toBe("4");
    }
  });

  it("v7 puts the Unix milliseconds in the first 48 bits, big-endian", () => {
    const ms = 0x017f22e279b0; // 2022-02-22T19:22:22.000Z, the RFC 9562 example
    expect(uuidV7(ms, zeros)).toBe("017f22e2-79b0-7000-8000-000000000000");
    expect(uuidV7(ms, ones)).toBe("017f22e2-79b0-7fff-bfff-ffffffffffff");
    const id = uuidV7(Date.UTC(2027, 0, 1), real);
    expect(id).toMatch(SHAPE);
    expect(id[14]).toBe("7");
    expect(inspectUuid(id)?.ms).toBe(Date.UTC(2027, 0, 1));
  });

  it("rejects timestamps v7 cannot hold", () => {
    expect(() => uuidV7(-1, zeros)).toThrow(RangeError);
    expect(() => uuidV7(2 ** 48, zeros)).toThrow(RangeError);
    expect(() => uuidV7(1.5, zeros)).toThrow(RangeError);
  });

  it("a v7 batch made in one millisecond still sorts in creation order", () => {
    const batch = uuidV7Batch(100, Date.UTC(2027, 0, 1), real);
    expect(new Set(batch).size).toBe(100);
    expect([...batch].sort()).toEqual(batch);
    batch.forEach((id) => expect(id).toMatch(SHAPE));
  });

  it("a v7 batch that runs out of room moves to the next millisecond instead of wrapping", () => {
    const batch = uuidV7Batch(3, 1000, ones);
    expect([...batch].sort()).toEqual(batch);
    expect(inspectUuid(batch[2])!.ms).toBeGreaterThan(1000);
  });

  it("generates between 1 and 100", () => {
    expect(generate("v4", 0, 0, real)).toHaveLength(1);
    expect(generate("v4", 500, 0, real)).toHaveLength(100);
    expect(generate("v7", 5, 0, real)).toHaveLength(5);
    expect(clampCount(Number.NaN)).toBe(1);
  });

  it("inspects version and variant", () => {
    expect(inspectUuid("00000000-0000-4000-8000-000000000000")).toEqual({ version: 4, variant: "RFC 9562" });
    expect(inspectUuid("{00000000-0000-1000-c000-000000000000}")?.variant).toBe("Microsoft (reserved)");
    expect(inspectUuid("not a uuid")).toBeNull();
  });

  it("parses arguments", () => {
    expect(parseUuidArgs([])).toEqual({ version: "v4", count: 1, ignored: [], clamped: false });
    expect(parseUuidArgs(["10", "--v7"])).toMatchObject({ version: "v7", count: 10 });
    expect(parseUuidArgs(["v7"])).toMatchObject({ version: "v7", count: 1 });
    expect(parseUuidArgs(["7"])).toMatchObject({ version: "v4", count: 7 });
    expect(parseUuidArgs(["-n", "3"])).toMatchObject({ count: 3 });
    expect(parseUuidArgs(["1000"])).toMatchObject({ count: 100, clamped: true });
    expect(parseUuidArgs(["banana"]).ignored).toEqual(["banana"]);
  });
});
