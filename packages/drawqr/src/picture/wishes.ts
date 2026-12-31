import type { Target } from "../fit/target.js";
import { InkIndex } from "../geom/inkIndex.js";
import type { Area } from "../geom/shapes.js";

/** Weight of "dark" inside a picture. Below text: a hole in a picture hurts less than a bent letter. */
export const PICTURE_INK_WEIGHT = 3;
/** Weight of "light" around a picture, which makes its outline readable. */
export const PICTURE_HALO_WEIGHT = 2;

/**
 * Asks for dark modules inside the pictures and light ones on every module
 * that touches an inked one, corners included. Modules farther out stay free.
 */
export function wishForPictures(target: Target, areas: readonly Area[]): void {
  const size = target.size;
  const index = new InkIndex(size);
  for (const area of areas) index.add(area);
  const inked = new Uint8Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (index.centre(x, y) === "ink") inked[y * size + x] = 1;
    }
  }
  const isInked = (x: number, y: number) =>
    x >= 0 && y >= 0 && x < size && y < size && inked[y * size + x] === 1;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (isInked(x, y)) {
        target.want(x, y, true, PICTURE_INK_WEIGHT);
        continue;
      }
      let touches = false;
      for (let dy = -1; dy <= 1 && !touches; dy++) {
        for (let dx = -1; dx <= 1 && !touches; dx++) touches = isInked(x + dx, y + dy);
      }
      if (touches) target.want(x, y, false, PICTURE_HALO_WEIGHT);
    }
  }
}
