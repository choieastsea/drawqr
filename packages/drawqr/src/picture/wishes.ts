import type { Target } from "../fit/target.js";
import { InkIndex } from "../geom/inkIndex.js";
import type { Area } from "../geom/shapes.js";

/** Weight of "dark" inside a picture. Below text: a hole in a picture hurts less than a bent letter. */
export const PICTURE_INK_WEIGHT = 3;
/** Weight of "light" around a picture, which makes its outline readable. */
export const PICTURE_HALO_WEIGHT = 2;

/** Asks for dark modules inside each picture and light ones in a one-module frame around it. */
export function wishForPictures(target: Target, areas: readonly Area[]): void {
  for (const area of areas) {
    const index = new InkIndex(target.size);
    index.add(area);
    const xs = area.rings.flatMap((ring) => ring.map((p) => p[0]));
    const ys = area.rings.flatMap((ring) => ring.map((p) => p[1]));
    for (let y = Math.floor(Math.min(...ys)) - 1; y <= Math.floor(Math.max(...ys)) + 1; y++) {
      for (let x = Math.floor(Math.min(...xs)) - 1; x <= Math.floor(Math.max(...xs)) + 1; x++) {
        if (index.centre(x, y) === "ink") target.want(x, y, true, PICTURE_INK_WEIGHT);
        else target.want(x, y, false, PICTURE_HALO_WEIGHT);
      }
    }
  }
}
