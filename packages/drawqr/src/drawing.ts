import type { Gap, Shape } from "./geom/shapes.js";

/**
 * A finished symbol as plain data, in module units without the quiet zone.
 * It has no colours; pass it to `toSvg` as often as you like.
 */
export interface Drawing {
  /** Modules per side. */
  readonly size: number;
  /** The QR matrix, row by row, 1 for dark. */
  readonly modules: Uint8Array;
  /** Ink, in painting order. */
  readonly shapes: readonly Shape[];
  /** Holes that remove all ink inside them. */
  readonly gaps: readonly Gap[];
}
