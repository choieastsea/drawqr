import type { Target } from "../fit/target.js";
import { distanceToSegment, type Point } from "../geom/point.js";

/** Weight of "dark" under a stroke. The heaviest wish: every miss bends a letter. */
const TEXT_INK_WEIGHT = 4;
/**
 * A module whose centre is this close to a stroke, in modules, is asked to be
 * dark. Half a module means every module a stroke runs through. Asking only
 * for the modules a stroke covers squarely left the rest light with ink on
 * their edge, and a slightly blurred photo then read them as dark: decoders
 * that read every clean render failed all blurred ones.
 */
const INK_REACH = 0.5;
/** Weight of "light" right beside a stroke, which keeps letters from drowning in modules. */
const TEXT_HALO_WEIGHT = 2;
/** Within this distance of a stroke, in modules, light is wanted at full weight. */
const HALO_NEAR = 1.3;
/**
 * Beyond `HALO_NEAR` the wish fades out, reaching nothing here. Fading by
 * distance means spare padding clears the space nearest the letters first,
 * evenly across the text, instead of wherever the bit order happens to start.
 */
const HALO_FAR = 3;

/** A line that may be wider than the words, such as the caller's ink. */
interface WideLine {
  readonly points: readonly Point[];
  readonly width: number;
}

/**
 * Asks for dark modules along the strokes and light ones around them, less
 * insistently with distance. Lines in `wide` that cover more than
 * `INK_REACH` on each side are measured from their edge, so that every module
 * they run through is asked to be dark as well.
 */
export function wishForText(
  target: Target,
  strokes: readonly (readonly Point[])[],
  wide: readonly WideLine[] = [],
): void {
  const size = target.size;
  const nearest = new Float64Array(size * size).fill(Number.POSITIVE_INFINITY);
  const lines = [...strokes.map((points) => ({ points, width: 0 })), ...wide];
  for (const { points: stroke, width } of lines) {
    const extra = Math.max(0, width / 2 - INK_REACH);
    const far = HALO_FAR + extra;
    for (let i = stroke.length === 1 ? 0 : 1; i < stroke.length; i++) {
      const a = stroke[Math.max(0, i - 1)] as Point;
      const b = stroke[i] as Point;
      const x0 = Math.max(0, Math.floor(Math.min(a[0], b[0]) - far));
      const y0 = Math.max(0, Math.floor(Math.min(a[1], b[1]) - far));
      const x1 = Math.min(size - 1, Math.floor(Math.max(a[0], b[0]) + far));
      const y1 = Math.min(size - 1, Math.floor(Math.max(a[1], b[1]) + far));
      for (let y = y0; y <= y1; y++) {
        for (let x = x0; x <= x1; x++) {
          const d = distanceToSegment([x + 0.5, y + 0.5], a, b) - extra;
          if (d < (nearest[y * size + x] as number)) nearest[y * size + x] = d;
        }
      }
    }
  }
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const d = nearest[y * size + x] as number;
      if (d < INK_REACH) target.want(x, y, true, TEXT_INK_WEIGHT);
      else if (d <= HALO_NEAR) target.want(x, y, false, TEXT_HALO_WEIGHT);
      else if (d < HALO_FAR) {
        target.want(x, y, false, (TEXT_HALO_WEIGHT * (HALO_FAR - d)) / (HALO_FAR - HALO_NEAR));
      }
    }
  }
}
