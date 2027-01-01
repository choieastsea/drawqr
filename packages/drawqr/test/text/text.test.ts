import { describe, expect, it } from "vitest";
import { Target } from "../../src/fit/target.js";
import { InkIndex } from "../../src/geom/inkIndex.js";
import type { Point } from "../../src/geom/point.js";
import { Rng } from "../../src/geom/rng.js";
import { BitMatrix } from "../../src/qr/bitMatrix.js";
import { bendText } from "../../src/text/bend.js";
import { inkDensity, layoutText } from "../../src/text/layout.js";
import type { TextLine } from "../../src/text/strokeSource.js";
import { wishForText } from "../../src/text/wishes.js";

/** A line of `count` square glyphs, each 0.6 em wide, standing on the baseline. */
function boxes(count: number): TextLine {
  const strokes: Point[][] = [];
  for (let i = 0; i < count; i++) {
    const x = i * 0.8;
    strokes.push([
      [x, 0],
      [x, -0.7],
      [x + 0.6, -0.7],
      [x + 0.6, 0],
      [x, 0],
    ]);
  }
  return { strokes };
}

function extent(strokes: readonly (readonly Point[])[]) {
  const xs = strokes.flat().map((p) => p[0]);
  const ys = strokes.flat().map((p) => p[1]);
  return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
}

describe("layoutText", () => {
  it("centres the block and keeps it inside the symbol", () => {
    const placed = layoutText([boxes(4), boxes(2)], 41, 0.6);
    const box = extent(placed.strokes);
    expect((box.x0 + box.x1) / 2).toBeCloseTo(20.5);
    expect((box.y0 + box.y1) / 2).toBeCloseTo(20.5);
    expect(box.x0 - 0.3).toBeGreaterThanOrEqual(1);
    expect(box.x1 + 0.3).toBeLessThanOrEqual(40);
    expect(placed.lineBoxes).toHaveLength(2);
  });

  it("uses the full width when the line sits between the finders", () => {
    const placed = layoutText([boxes(12)], 41, 0.6);
    const box = extent(placed.strokes);
    expect(box.x1 - box.x0 + 0.6).toBeCloseTo(39, 3);
    expect(placed.letterSize).toBeCloseTo(38.4 / (11 * 0.8 + 0.6), 3);
  });

  it("narrows lines that pass the finder patterns", () => {
    const placed = layoutText([boxes(3), boxes(3), boxes(3), boxes(3)], 41, 0.6);
    for (const box of placed.lineBoxes) {
      if (box.y0 < 9 || box.y1 > 32) {
        expect(box.x0).toBeGreaterThanOrEqual(9 - 1e-9);
        expect(box.x1).toBeLessThanOrEqual(32 + 1e-9);
      }
    }
    expect(placed.lineBoxes[0]?.y0).toBeLessThan(9);
  });

  it("caps the size of very short text", () => {
    expect(layoutText([boxes(1)], 41, 0.6).letterSize).toBeCloseTo(20.5);
  });

  it("returns nothing for lines without ink", () => {
    expect(layoutText([{ strokes: [] }], 41, 0.6)).toEqual({
      strokes: [],
      letterSize: 0,
      lineBoxes: [],
    });
  });

  it("drops empty strokes", () => {
    const placed = layoutText([{ strokes: [[], ...boxes(1).strokes] }], 25, 0.6);
    expect(placed.strokes).toHaveLength(1);
  });

  it("skips blank lines but keeps their height", () => {
    const withBlank = layoutText([boxes(2), { strokes: [] }, boxes(2)], 41, 0.6);
    const without = layoutText([boxes(2), boxes(2)], 41, 0.6);
    expect(withBlank.lineBoxes).toHaveLength(2);
    const gap = (p: typeof without) =>
      ((p.lineBoxes[1]?.y0 ?? 0) - (p.lineBoxes[0]?.y1 ?? 0)) / p.letterSize;
    expect(gap(withBlank)).toBeGreaterThan(gap(without) + 1);
  });

  it("measures denser ink for smaller glyph spacing", () => {
    const sparse = layoutText([boxes(3)], 41, 0.6);
    const hatch: TextLine = {
      strokes: Array.from({ length: 12 }, (_, i): Point[] => [
        [i * 0.05, 0],
        [i * 0.05, -0.7],
      ]),
    };
    const dense = layoutText([hatch, boxes(12)], 41, 0.6);
    expect(inkDensity(dense)).toBeGreaterThan(inkDensity(sparse));
    expect(inkDensity(dense)).toBeGreaterThan(0.6);
  });
});

describe("wishForText", () => {
  it("asks for dark under a stroke and light around it", () => {
    const target = new Target(9);
    wishForText(target, [
      [
        [1.5, 4.5],
        [7.5, 4.5],
      ],
    ]);
    const at = (x: number, y: number) => y * 9 + x;
    expect(target.darkAt(at(4, 4))).toBe(true);
    expect(target.weightAt(at(4, 4))).toBeGreaterThan(target.weightAt(at(4, 3)));
    expect(target.weightAt(at(4, 3))).toBeGreaterThan(0);
    expect(target.darkAt(at(4, 3))).toBe(false);
    expect(target.weightAt(at(4, 2))).toBeLessThan(target.weightAt(at(4, 3)));
    expect(target.weightAt(at(4, 2))).toBeGreaterThan(0);
    expect(target.weightAt(at(4, 0))).toBe(0);
  });

  it("asks for dark wherever a stroke runs through a module, even off centre", () => {
    const target = new Target(5);
    wishForText(target, [
      [
        [0.5, 2.9],
        [4.5, 2.9],
      ],
    ]);
    expect(target.darkAt(2 * 5 + 2)).toBe(true);
    expect(target.darkAt(3 * 5 + 2)).toBe(false);
    expect(target.weightAt(3 * 5 + 2)).toBeGreaterThan(0);
  });

  it("asks for dark under the whole width of a wide line", () => {
    const target = new Target(11);
    const points = [[0.5, 5.5] as const, [10.5, 5.5] as const];
    wishForText(target, [], [{ points, width: 3.2 }]);
    const column = Array.from({ length: 11 }, (_, y) => target.darkAt(y * 11 + 5));
    expect(column).toEqual(column.map((_, y) => Math.abs(y - 5) < 1.6));
  });
});

describe("bendText", () => {
  function randomMatrix(size: number, seed: number): BitMatrix {
    const rng = new Rng(seed);
    const matrix = new BitMatrix(size);
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size; x++) matrix.set(x, y, rng.next() < 0.5);
    return matrix;
  }

  it("clears every light centre, whatever the matrix", () => {
    const size = 25;
    for (const width of [0.4, 0.5, 0.6]) {
      for (let seed = 0; seed < 20; seed++) {
        const matrix = randomMatrix(size, seed);
        const placed = layoutText([boxes(3), boxes(4)], size, width);
        const { strokes } = bendText(placed.strokes, width, matrix);
        const index = new InkIndex(size);
        for (const points of strokes) index.add({ type: "stroke", width, points });
        for (let y = 0; y < size; y++) {
          for (let x = 0; x < size; x++) {
            if (!matrix.get(x, y))
              expect(index.centre(x, y), `${x},${y} seed ${seed}`).toBe("clear");
          }
        }
      }
    }
  });

  it("leaves strokes alone on an all-dark matrix", () => {
    const matrix = new BitMatrix(25);
    for (let y = 0; y < 25; y++) for (let x = 0; x < 25; x++) matrix.set(x, y, true);
    const placed = layoutText([boxes(3)], 25, 0.6);
    const { strokes, bentRatio } = bendText(placed.strokes, 0.6, matrix);
    expect(bentRatio).toBe(0);
    expect(strokes[0]).toHaveLength(5);
  });

  const line = [
    [1.5, 2.5],
    [3.5, 2.5],
  ] as const;

  it("passes an empty stroke through and still bends the others", () => {
    const { strokes, bentRatio } = bendText([[], line], 0.6, new BitMatrix(5));
    expect(strokes[0]).toEqual([]);
    expect(bentRatio).toBeGreaterThan(0);
  });

  it("refuses a width too large to pass between two centres", () => {
    expect(() => bendText([line], 0.9, new BitMatrix(5))).toThrow(RangeError);
  });

  it("slides a stroke that lies wholly on a light centre off it, keeping its shape", () => {
    const tick: Point[] = [
      [2.4, 2.55],
      [2.6, 2.55],
    ];
    const [moved] = bendText([tick], 0.6, new BitMatrix(5)).strokes;
    const index = new InkIndex(5);
    index.add({ type: "stroke", width: 0.6, points: moved ?? [] });
    expect(index.centre(2, 2)).toBe("clear");
    const after = extent([moved ?? []]);
    expect(after.x1 - after.x0).toBeCloseTo(0.2, 6);
    expect(after.y1 - after.y0).toBeCloseTo(0, 6);
    // The tick sat just below the centre, so that is the side it leaves on.
    expect(after.y0).toBeGreaterThan(2.55);
    expect(after.y0).toBeLessThan(3);
  });

  it("reports how much of the text moved", () => {
    const placed = layoutText([boxes(3)], 25, 0.6);
    const { bentRatio } = bendText(placed.strokes, 0.6, new BitMatrix(25));
    expect(bentRatio).toBeGreaterThan(0.1);
    expect(bentRatio).toBeLessThanOrEqual(1);
  });

  it("never moves the text farther than one keep-out circle", () => {
    const placed = layoutText([boxes(2)], 25, 0.6);
    const before = extent(placed.strokes);
    const after = extent(bendText(placed.strokes, 0.6, randomMatrix(25, 3)).strokes);
    expect(Math.abs(after.x0 - before.x0)).toBeLessThan(0.85);
    expect(Math.abs(after.y1 - before.y1)).toBeLessThan(0.85);
  });
});
