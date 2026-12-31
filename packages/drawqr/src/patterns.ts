import type { Point } from "./geom/point.js";
import type { Area } from "./geom/shapes.js";
import type { SymbolLayout } from "./qr/symbolLayout.js";

/** A square ring: `outer` modules from the centre module to its outside edge, with a hole. */
function ring(cx: number, cy: number, outer: number, hole: number): Area {
  const square = (r: number, clockwise: boolean): Point[] => {
    const corners: Point[] = [
      [cx - r, cy - r],
      [cx + 1 + r, cy - r],
      [cx + 1 + r, cy + 1 + r],
      [cx - r, cy + 1 + r],
    ];
    return clockwise ? corners : corners.reverse();
  };
  // Opposite winding makes the inner square a hole under the non-zero rule.
  return {
    type: "area",
    rings: hole < 0 ? [square(outer, true)] : [square(outer, true), square(hole, false)],
  };
}

/**
 * Finder and alignment patterns as plain squares. Scanners locate the symbol
 * by these, so they are drawn the standard way whatever the concept.
 */
export function patternMarks(layout: SymbolLayout): Area[] {
  const marks: Area[] = [];
  for (const { x, y } of layout.finders) marks.push(ring(x, y, 3, 2), ring(x, y, 1, -1));
  for (const { x, y } of layout.alignments) marks.push(ring(x, y, 2, 1), ring(x, y, 0, -1));
  return marks;
}
