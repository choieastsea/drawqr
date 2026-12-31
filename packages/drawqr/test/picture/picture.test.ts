import { describe, expect, it } from "vitest";
import { DrawQrError } from "../../src/errors.js";
import { Target } from "../../src/fit/target.js";
import { insideRings } from "../../src/geom/inkIndex.js";
import { boxesOverlap } from "../../src/geom/point.js";
import { Rng } from "../../src/geom/rng.js";
import { heart, star } from "../../src/picture/builtin.js";
import { parsePath } from "../../src/picture/path.js";
import { pictureAreas } from "../../src/picture/picture.js";
import { placePictures } from "../../src/picture/place.js";
import { wishForPictures } from "../../src/picture/wishes.js";
import { SymbolLayout } from "../../src/qr/symbolLayout.js";

function bounds(rings: readonly (readonly (readonly [number, number])[])[]) {
  const xs = rings.flat().map((p) => p[0]);
  const ys = rings.flat().map((p) => p[1]);
  return { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) };
}

describe("parsePath", () => {
  it("reads absolute and relative lines", () => {
    expect(parsePath("M10 10 h20 v20 H10 z")).toEqual([
      [
        [10, 10],
        [30, 10],
        [30, 30],
        [10, 30],
      ],
    ]);
    expect(parsePath("m1,1 l2,0 0,2z M10 10L12 10 12 12Z")).toHaveLength(2);
  });

  it("treats extra coordinate pairs after M as lines", () => {
    expect(parsePath("M0 0 10 0 10 10")[0]).toHaveLength(3);
  });

  it("flattens curves onto the curve itself", () => {
    const [ring] = parsePath("M0 0 C0 50 100 50 100 0 Z");
    const peak = Math.max(...(ring ?? []).map((p) => p[1]));
    expect(peak).toBeCloseTo(37.5, 1);
    const [quad] = parsePath("M0 0 Q50 100 100 0 Z");
    expect(Math.max(...(quad ?? []).map((p) => p[1]))).toBeCloseTo(50, 0);
  });

  it("continues smooth curves from the previous handle", () => {
    const [smooth] = parsePath("M0 0 C0 20 20 20 20 0 S40 -20 40 0 Z");
    expect(Math.min(...(smooth ?? []).map((p) => p[1]))).toBeCloseTo(-15, 0);
  });

  it("draws arcs, including packed flags", () => {
    const [half] = parsePath("M0 50 A50 50 0 0 1 100 50 Z");
    expect(bounds([half ?? []])).toMatchObject({ x0: 0, x1: 100 });
    expect(Math.min(...(half ?? []).map((p) => p[1]))).toBeCloseTo(0, 5);
    const [packed] = parsePath("M0 50a50 50 0 01100 0z");
    expect(packed?.at(-1)).toEqual([100, 50]);
  });

  it("rejects anything that is not path data", () => {
    for (const bad of ['M0 0"/><script>', "L0 0", "M0 0 L1", "M0 0 X1 1", "M0 0 A1 1 0 2 0 1 1"]) {
      expect(() => parsePath(bad), bad).toThrow(DrawQrError);
    }
  });

  it("starts a new subpath where the closed one began", () => {
    expect(parsePath("M0 0H10V10Z L-10 0 -10 10Z")).toEqual([
      [
        [0, 0],
        [10, 0],
        [10, 10],
      ],
      [
        [0, 0],
        [-10, 0],
        [-10, 10],
      ],
    ]);
    expect(parsePath("M0 0 L5 5 Z L10 0 10 10 Z")).toHaveLength(1);
  });

  it("drops subpaths too short to enclose anything", () => {
    expect(parsePath("M0 0 L1 1")).toEqual([]);
  });
});

describe("built-in pictures", () => {
  it("fill most of their box and contain their middle", () => {
    for (const picture of [heart, star]) {
      const [area] = pictureAreas(picture, { x0: 0, y0: 0, x1: 100, y1: 100 });
      if (!area) throw new Error("no area");
      const box = bounds(area.rings);
      expect(box.x0).toBeGreaterThanOrEqual(0);
      expect(box.y1).toBeLessThanOrEqual(100);
      expect(box.x1 - box.x0).toBeGreaterThan(80);
      expect(insideRings(area.rings, 50, 50)).toBe(true);
      expect(insideRings(area.rings, 2, 2)).toBe(false);
    }
  });
});

describe("placePictures", () => {
  const layout = new SymbolLayout(6);

  it("keeps pictures off function patterns, taken boxes and each other", () => {
    const taken = [{ x0: 9, y0: 14, x1: 32, y1: 27 }];
    for (let seed = 0; seed < 30; seed++) {
      const boxes = placePictures([heart, star], 4, layout, taken, new Rng(seed)).map((areas) =>
        bounds(areas.flatMap((area) => area.rings)),
      );
      expect(boxes.length).toBeGreaterThan(0);
      for (const [i, box] of boxes.entries()) {
        expect(boxesOverlap(box, taken[0]!)).toBe(false);
        for (let y = Math.floor(box.y0); y < box.y1; y++) {
          for (let x = Math.floor(box.x0); x < box.x1; x++) {
            expect(layout.isFunction(x, y), `${x},${y}`).toBe(false);
          }
        }
        for (const other of boxes.slice(i + 1)) expect(boxesOverlap(box, other)).toBe(false);
      }
    }
  });

  it("stays off version information on larger symbols", () => {
    const large = new SymbolLayout(10);
    for (let seed = 0; seed < 30; seed++) {
      for (const areas of placePictures([star], 6, large, [], new Rng(seed))) {
        const box = bounds(areas.flatMap((area) => area.rings));
        for (let y = Math.floor(box.y0); y < box.y1; y++) {
          for (let x = Math.floor(box.x0); x < box.x1; x++) {
            expect(large.isFunction(x, y), `${x},${y}`).toBe(false);
          }
        }
      }
    }
  });

  it("stops when the symbol is full", () => {
    const everything = [{ x0: 0, y0: 0, x1: 41, y1: 41 }];
    expect(placePictures([heart], 3, layout, everything, new Rng(1))).toEqual([]);
    expect(placePictures([heart], 50, layout, [], new Rng(1)).length).toBeLessThan(50);
  });

  it("cycles through the pictures and follows the seed", () => {
    const run = (seed: number) => placePictures([heart, star], 3, layout, [], new Rng(seed));
    expect(run(2)).toEqual(run(2));
    expect(run(2)).not.toEqual(run(3));
    const points = (i: number) => run(2)[i]?.[0]?.rings[0]?.length;
    expect(points(0)).toBe(points(2));
    expect(points(0)).not.toBe(points(1));
  });
});

describe("wishForPictures", () => {
  it("wants dark inside the outline and light in a frame around it", () => {
    const target = new Target(21);
    wishForPictures(target, pictureAreas(star, { x0: 7, y0: 7, x1: 14, y1: 14 }));
    const at = (x: number, y: number) => y * 21 + x;
    expect(target.darkAt(at(10, 10))).toBe(true);
    expect(target.weightAt(at(10, 10))).toBeGreaterThan(target.weightAt(at(7, 7)));
    expect(target.darkAt(at(7, 7))).toBe(false);
    expect(target.weightAt(at(4, 10))).toBe(0);
  });

  it("leaves modules free that touch no inked module", () => {
    const target = new Target(21);
    // Two bars at the edges of the box; the gap between them is not a halo.
    const bars = { name: "bars", paths: ["M0 0H100V20H0Z", "M0 80H100V100H0Z"] };
    wishForPictures(target, pictureAreas(bars, { x0: 5, y0: 5, x1: 15, y1: 15 }));
    const at = (x: number, y: number) => y * 21 + x;
    expect(target.darkAt(at(10, 5))).toBe(true);
    expect(target.darkAt(at(10, 14))).toBe(true);
    expect(target.weightAt(at(10, 7))).toBeGreaterThan(0);
    expect(target.weightAt(at(10, 10))).toBe(0);
  });

  it("fills overlapping paths even when they wind in opposite directions", () => {
    const target = new Target(21);
    const overlap = { name: "overlap", paths: ["M0 0H100V100H0Z", "M20 20V80H80V20Z"] };
    wishForPictures(target, pictureAreas(overlap, { x0: 5, y0: 5, x1: 15, y1: 15 }));
    expect(target.darkAt(10 * 21 + 10)).toBe(true);
  });
});
