import type { Point } from "../../src/geom/point.js";
import type { StrokeSource } from "../../src/text/strokeSource.js";

/** Glyph shapes in a 0.6 × 0.7 em cell, cycled by character code. */
const SHAPES: readonly (readonly Point[])[][] = [
  [
    [
      [0, 0],
      [0, -0.7],
      [0.6, -0.7],
      [0.6, 0],
      [0, 0],
    ],
  ],
  [
    [
      [0, -0.7],
      [0.6, 0],
    ],
    [
      [0.6, -0.7],
      [0, 0],
    ],
  ],
  [
    [
      [0, 0],
      [0.3, -0.7],
      [0.6, 0],
    ],
    [
      [0.15, -0.3],
      [0.45, -0.3],
    ],
  ],
];

/** A stand-in font: every character becomes a simple shape; `?` has no glyph. */
export const blockFont: StrokeSource = {
  async read(text) {
    const missing: string[] = [];
    const lines = text.split("\n").map((line) => {
      const strokes: Point[][] = [];
      for (const [i, char] of [...line].entries()) {
        if (char === "?") missing.push(char);
        if (char === " " || char === "?") continue;
        const shape = SHAPES[(char.codePointAt(0) ?? 0) % SHAPES.length] ?? [];
        for (const stroke of shape) strokes.push(stroke.map(([x, y]) => [x + i * 0.8, y]));
      }
      return { strokes };
    });
    return { lines, missing };
  },
};
