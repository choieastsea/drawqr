import { describe, expect, it } from "vitest";
import { bars } from "../../src/concepts/bars.js";
import type { Concept } from "../../src/concepts/concept.js";
import { doodle } from "../../src/concepts/doodle.js";
import type { Drawing } from "../../src/drawing.js";
import { Rng } from "../../src/geom/rng.js";
import { toShape } from "../../src/geom/shapes.js";
import { verify } from "../../src/verify/verify.js";

/** A random grid drawn by the concept alone. */
function draw(concept: Concept, size: number, seed: number, strokeWidth: number): Drawing {
  const rng = new Rng(seed);
  const modules = new Uint8Array(size * size);
  for (let i = 0; i < modules.length; i++) modules[i] = rng.next() < 0.5 ? 1 : 0;
  const isDark = (x: number, y: number) =>
    x >= 0 && y >= 0 && x < size && y < size && modules[y * size + x] === 1;
  const marks = concept.draw({
    size,
    strokeWidth,
    dotWidth: 0.8,
    rng: rng.fork(),
    isDark,
    needsInk: isDark,
  });
  return { size, modules, gaps: [], shapes: marks.map((mark) => toShape(mark, "module")) };
}

describe.each([bars, doodle])("concept $name", (concept) => {
  it("covers every dark centre and no light one, for many seeds and widths", () => {
    for (const width of [0.4, 0.5, 0.6]) {
      for (let seed = 0; seed < 60; seed++) {
        expect(verify(draw(concept, 29, seed, width)), `seed ${seed} width ${width}`).toEqual([]);
      }
    }
  });

  it("draws the same thing for the same seed", () => {
    expect(draw(concept, 21, 5, 0.6)).toEqual(draw(concept, 21, 5, 0.6));
  });

  it("draws nothing when nothing needs ink", () => {
    const none = () => false;
    const context = {
      size: 9,
      strokeWidth: 0.6,
      dotWidth: 0.8,
      rng: new Rng(1),
      isDark: none,
      needsInk: none,
    };
    expect(concept.draw(context)).toEqual([]);
  });

  it("leaves alone dark modules that are already covered", () => {
    const context = {
      size: 3,
      strokeWidth: 0.6,
      dotWidth: 0.8,
      rng: new Rng(1),
      isDark: () => true,
      needsInk: (x: number, y: number) => x === 1 && y === 1,
    };
    const drawing: Drawing = {
      size: 3,
      modules: Uint8Array.from([0, 0, 0, 0, 1, 0, 0, 0, 0]),
      gaps: [],
      shapes: concept.draw(context).map((mark) => toShape(mark, "module")),
    };
    expect(verify(drawing)).toEqual([]);
  });
});

describe("bars", () => {
  it("joins a run into one stroke and draws a lone module as a larger dot", () => {
    const row = [1, 1, 1, 0, 1];
    const needsInk = (x: number, y: number) => y === 0 && row[x] === 1;
    const marks = bars.draw({
      size: 5,
      strokeWidth: 0.6,
      dotWidth: 0.8,
      rng: new Rng(1),
      isDark: needsInk,
      needsInk,
    });
    expect(marks).toEqual([
      {
        type: "stroke",
        width: 0.6,
        points: [
          [0.5, 0.5],
          [2.5, 0.5],
        ],
      },
      { type: "stroke", width: 0.8, points: [[4.5, 0.5]] },
    ]);
  });
});

describe("doodle", () => {
  it("draws far fewer strokes than modules", () => {
    const drawing = draw(doodle, 29, 3, 0.6);
    const dark = drawing.modules.reduce((sum, m) => sum + m, 0);
    expect(drawing.shapes.length).toBeLessThan(dark / 2);
  });
});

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
