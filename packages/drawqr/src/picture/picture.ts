import type { Box } from "../geom/point.js";
import type { Area } from "../geom/shapes.js";
import { parsePath } from "./path.js";

/** Side of the box picture paths are drawn in. */
export const PICTURE_BOX = 100;

/**
 * A filled shape to place among the modules: SVG path data inside a
 * 100 × 100 box. Only the outline matters; strokes, colours and transforms
 * are not part of a picture.
 */
export interface Picture {
  readonly name: string;
  readonly paths: readonly string[];
}

/**
 * The picture scaled into `box`, one area per path. Paths stay separate so
 * that each is filled on its own, as separate SVG paths would be.
 */
export function pictureAreas(picture: Picture, box: Box): Area[] {
  const scaleX = (box.x1 - box.x0) / PICTURE_BOX;
  const scaleY = (box.y1 - box.y0) / PICTURE_BOX;
  return picture.paths.map((path) => ({
    type: "area",
    rings: parsePath(path).map((ring) =>
      ring.map(([x, y]) => [box.x0 + x * scaleX, box.y0 + y * scaleY] as const),
    ),
  }));
}
