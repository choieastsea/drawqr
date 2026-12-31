import { type Box, boxesOverlap } from "../geom/point.js";
import type { Rng } from "../geom/rng.js";
import type { Area } from "../geom/shapes.js";
import type { SymbolLayout } from "../qr/symbolLayout.js";
import { type Picture, pictureArea } from "./picture.js";

/** Side of a placed picture as a share of the symbol. */
const PICTURE_SHARE = 0.17;
/** Modules kept free between two pictures. */
const SPACING = 1;
/** Rows and columns taken by a finder pattern, its separator and the timing line. */
const FINDER_ZONE = 9;

function grow(box: Box, by: number): Box {
  return { x0: box.x0 - by, y0: box.y0 - by, x1: box.x1 + by, y1: box.y1 + by };
}

/**
 * Places up to `count` pictures, cycling through `pictures`, on whole-module
 * positions that avoid function patterns, the boxes in `taken` and each
 * other. Stops early when no free position is left.
 */
export function placePictures(
  pictures: readonly Picture[],
  count: number,
  layout: SymbolLayout,
  taken: readonly Box[],
  rng: Rng,
): Area[] {
  const size = layout.size;
  const side = Math.max(3, Math.round(size * PICTURE_SHARE));
  const blocked: Box[] = [
    { x0: 0, y0: 0, x1: FINDER_ZONE, y1: FINDER_ZONE },
    { x0: size - FINDER_ZONE, y0: 0, x1: size, y1: FINDER_ZONE },
    { x0: 0, y0: size - FINDER_ZONE, x1: FINDER_ZONE, y1: size },
    // The timing lines alternate, so a picture across them would be cut to pieces.
    { x0: 0, y0: 6, x1: size, y1: 7 },
    { x0: 6, y0: 0, x1: 7, y1: size },
    ...layout.alignments.map((a) => ({ x0: a.x - 2, y0: a.y - 2, x1: a.x + 3, y1: a.y + 3 })),
    ...taken,
  ];

  const areas: Area[] = [];
  for (let n = 0; n < count && pictures.length > 0; n++) {
    const free: Box[] = [];
    for (let y = 1; y + side <= size - 1; y++) {
      for (let x = 1; x + side <= size - 1; x++) {
        const box = { x0: x, y0: y, x1: x + side, y1: y + side };
        if (!blocked.some((other) => boxesOverlap(box, other))) free.push(box);
      }
    }
    const box = free[rng.int(free.length)];
    if (!box) break;
    areas.push(pictureArea(pictures[n % pictures.length] as Picture, box));
    blocked.push(grow(box, SPACING));
  }
  return areas;
}
