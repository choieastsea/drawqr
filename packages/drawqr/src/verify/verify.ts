import type { Drawing } from "../drawing.js";
import { InkIndex } from "../geom/inkIndex.js";

/** A module whose centre does not look the way the matrix says. */
export interface Mismatch {
  readonly x: number;
  readonly y: number;
  /** What the matrix holds there. */
  readonly expected: "dark" | "light";
}

/**
 * Samples the drawing around every module centre and lists the modules that
 * disagree with the matrix. A dark module must be inked on and around its
 * centre; a light one must be empty there. An empty list means a scanner that
 * samples centres reads the symbol without using error correction.
 */
export function verify(drawing: Drawing): Mismatch[] {
  const { size, modules } = drawing;
  const index = new InkIndex(size);
  for (const shape of drawing.shapes) index.add(shape);
  for (const gap of drawing.gaps) index.addGap(gap);
  const mismatches: Mismatch[] = [];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dark = modules[y * size + x] === 1;
      if (index.centre(x, y) !== (dark ? "ink" : "clear")) {
        mismatches.push({ x, y, expected: dark ? "dark" : "light" });
      }
    }
  }
  return mismatches;
}
