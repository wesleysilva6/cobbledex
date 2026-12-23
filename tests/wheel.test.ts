import { describe, expect, it } from "vitest";
import { parseItems, pickIndex, sliceAngles, chances } from "../src/lib/wheel";

describe("lista da roleta", () => {
  it("uma opção por linha, com peso opcional", () => {
    expect(parseItems("Pizza *3\n\n  Sushi  \nAçaí*2\nNada *0\nBox")).toEqual([
      { label: "Pizza", w: 3 }, { label: "Sushi", w: 1 }, { label: "Açaí", w: 2 }, { label: "Box", w: 1 },
    ]);
  });
  it("peso máximo 20 e limite de opções", () => {
    expect(parseItems("A *99")[0].w).toBe(20);
    expect(parseItems("a\nb\nc", 2)).toHaveLength(2);
  });
});

describe("sorteio com peso", () => {
  it("cada número sorteado cai na fatia certa", () => {
    // pesos 1, 3, 2 → [0] [1 2 3] [4 5]
    const hits = Array.from({ length: 6 }, (_, r) => pickIndex([1, 3, 2], () => r));
    expect(hits).toEqual([0, 1, 1, 1, 2, 2]);
  });
  it("peso zero nunca sai", () => {
    for (let r = 0; r < 4; r++) expect(pickIndex([0, 4, 0], () => r)).toBe(1);
    expect(pickIndex([0, 0], () => 0)).toBe(-1);
  });
  it("fatias somam 360° e seguem o peso", () => {
    const s = sliceAngles([1, 3]);
    expect(s[0]).toEqual({ start: 0, size: 90 });
    expect(s[1].start + s[1].size).toBeCloseTo(360);
    expect(chances([1, 3])).toEqual([0.25, 0.75]);
  });
});
