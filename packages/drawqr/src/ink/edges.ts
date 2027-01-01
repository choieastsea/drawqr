import { InkIndex } from "../geom/inkIndex.js";
import { type Shape, toShape } from "../geom/shapes.js";
import type { BitMatrix } from "../qr/bitMatrix.js";

/**
 * Diameter of a dot that completes a dark module at the edge of a stroke. It
 * touches the stroke, so it can be smaller than a dot that stands alone, and
 * a smaller one leaves the outline smoother.
 */
const EDGE_DOT_WIDTH = 0.6;

/**
 * Completes the dark modules a stroke covers only in part, in the stroke's own
 * group. Left to the concept they would be drawn in the module colour and
 * leave specks along the outline. The dots are added to `index`.
 */
export function fillEdges(ink: readonly Shape[], matrix: BitMatrix, index: InkIndex): Shape[] {
  const edges: Shape[] = [];
  for (const group of new Set(ink.map((shape) => shape.group))) {
    const own = new InkIndex(matrix.size);
    for (const shape of ink) if (shape.group === group) own.add(shape);
    for (let y = 0; y < matrix.size; y++) {
      for (let x = 0; x < matrix.size; x++) {
        if (!matrix.get(x, y) || index.centre(x, y) === "ink" || own.centre(x, y) === "clear") {
          continue;
        }
        const dot = toShape(
          { type: "stroke", width: EDGE_DOT_WIDTH, points: [[x + 0.5, y + 0.5]] },
          "text",
          group,
        );
        edges.push(dot);
        index.add(dot);
      }
    }
  }
  return edges;
}
