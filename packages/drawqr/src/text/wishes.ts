import type { Target } from "../fit/target.js";
import { CENTRE_MARGIN } from "../geom/inkIndex.js";
import { distanceToSegment, type Point } from "../geom/point.js";

/** Weight of "dark" under a stroke. The heaviest wish: every miss bends a letter. */
export const TEXT_INK_WEIGHT = 4;
/** Weight of "light" beside a stroke, which keeps letters from drowning in modules. */
export const TEXT_HALO_WEIGHT = 2;
/** How far from a stroke, in modules, the surroundings are asked to stay light. */
const HALO = 1.3;

/**
 * Asks for dark modules where strokes solidly cover a centre and light ones
 * around them. A centre that a stroke only grazes is asked to be light, so
 * the stroke needs the smallest nudge to clear it.
 */
export function wishForText(
  target: Target,
  strokes: readonly (readonly Point[])[],
  strokeWidth: number,
): void {
  const size = target.size;
  const nearest = new Float64Array(size * size).fill(Number.POSITIVE_INFINITY);
  for (const stroke of strokes) {
    for (let i = stroke.length === 1 ? 0 : 1; i < stroke.length; i++) {
      const a = stroke[Math.max(0, i - 1)] as Point;
      const b = stroke[i] as Point;
      const x0 = Math.max(0, Math.floor(Math.min(a[0], b[0]) - HALO));
      const y0 = Math.max(0, Math.floor(Math.min(a[1], b[1]) - HALO));
      const x1 = Math.min(size - 1, Math.floor(Math.max(a[0], b[0]) + HALO));
      const y1 = Math.min(size - 1, Math.floor(Math.max(a[1], b[1]) + HALO));
      for (let y = y0; y <= y1; y++) {
        for (let x = x0; x <= x1; x++) {
          const d = distanceToSegment([x + 0.5, y + 0.5], a, b);
          if (d < (nearest[y * size + x] as number)) nearest[y * size + x] = d;
        }
      }
    }
  }
  const solid = strokeWidth / 2 - CENTRE_MARGIN;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const d = nearest[y * size + x] as number;
      if (d <= solid) target.want(x, y, true, TEXT_INK_WEIGHT);
      else if (d <= HALO) target.want(x, y, false, TEXT_HALO_WEIGHT);
    }
  }
}
