import { describe, expect, it } from "vitest";
import type { Drawing } from "../../src/drawing.js";
import { verify } from "../../src/verify/verify.js";

describe("verify", () => {
  it("reports missing and stray ink with the expected colour", () => {
    const drawing: Drawing = {
      size: 2,
      modules: Uint8Array.from([1, 0, 0, 0]),
      gaps: [],
      shapes: [{ type: "stroke", role: "module", width: 0.6, points: [[1.5, 0.5]] }],
    };
    expect(verify(drawing)).toEqual([
      { x: 0, y: 0, expected: "dark" },
      { x: 1, y: 0, expected: "light" },
    ]);
  });

  it("honours gaps", () => {
    const drawing: Drawing = {
      size: 1,
      modules: Uint8Array.from([0]),
      gaps: [{ x: 0.5, y: 0.5, radius: 0.3 }],
      shapes: [{ type: "stroke", role: "text", width: 0.6, points: [[0.5, 0.5]] }],
    };
    expect(verify(drawing)).toEqual([]);
  });
});
