import { type Box, boxesOverlap } from "../geom/point.js";
import type { Rng } from "../geom/rng.js";
import type { Area } from "../geom/shapes.js";
import type { SymbolLayout } from "../qr/symbolLayout.js";
import { type Picture, pictureAreas } from "./picture.js";

/** Side of a placed picture as a share of the symbol. */
const PICTURE_SHARE = 0.17;
/** Modules kept free between two pictures. */
const SPACING = 1;

function grow(box: Box, by: number): Box {
  return { x0: box.x0 - by, y0: box.y0 - by, x1: box.x1 + by, y1: box.y1 + by };
}

/** Counts function modules in any rectangle in constant time. */
function functionCounter(layout: SymbolLayout): (box: Box) => number {
  const n = layout.size + 1;
  const sums = new Int32Array(n * n);
  for (let y = 0; y < layout.size; y++) {
    for (let x = 0; x < layout.size; x++) {
      sums[(y + 1) * n + x + 1] =
        Number(layout.isFunction(x, y)) +
        (sums[y * n + x + 1] as number) +
        (sums[(y + 1) * n + x] as number) -
        (sums[y * n + x] as number);
    }
  }
  const at = (x: number, y: number) => sums[y * n + x] as number;
  return (box) => at(box.x1, box.y1) - at(box.x0, box.y1) - at(box.x1, box.y0) + at(box.x0, box.y0);
}

/**
 * Places up to `count` pictures, cycling through `pictures`, on whole-module
 * positions that contain no function module and avoid the boxes in `taken`
 * and each other. Function modules cannot change colour, so a picture over
 * them would be cut to pieces. Stops early when no free position is left.
 * Returns the areas of each placed picture.
 */
export function placePictures(
  pictures: readonly Picture[],
  count: number,
  layout: SymbolLayout,
  taken: readonly Box[],
  rng: Rng,
): Area[][] {
  const size = layout.size;
  const side = Math.max(3, Math.round(size * PICTURE_SHARE));
  const functionModules = functionCounter(layout);
  const blocked = [...taken];

  const placed: Area[][] = [];
  for (let n = 0; n < count && pictures.length > 0; n++) {
    const free: Box[] = [];
    for (let y = 1; y + side <= size - 1; y++) {
      for (let x = 1; x + side <= size - 1; x++) {
        const box = { x0: x, y0: y, x1: x + side, y1: y + side };
        if (functionModules(box) > 0) continue;
        if (!blocked.some((other) => boxesOverlap(box, other))) free.push(box);
      }
    }
    const box = free[rng.int(free.length)];
    if (!box) break;
    placed.push(pictureAreas(pictures[n % pictures.length] as Picture, box));
    blocked.push(grow(box, SPACING));
  }
  return placed;
}
