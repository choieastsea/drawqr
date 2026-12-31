import type { Point } from "../geom/point.js";
import type { Mark } from "../geom/shapes.js";
import type { Concept } from "./concept.js";

/** How far a point may wander from its module centre. Must stay well inside the ink. */
const JITTER = 0.06;
/** Shortest and longest scribble, in modules visited. */
const MIN_RUN = 4;
const MAX_RUN = 12;
/** Chance of carrying on in the same direction when that is possible. */
const KEEP_HEADING = 0.6;
/** Points drawn per step between two modules. */
const CURVE_PIECES = 4;

const HEADINGS: readonly Point[] = [
  [1, 0],
  [1, 1],
  [0, 1],
  [-1, 1],
  [-1, 0],
  [-1, -1],
  [0, -1],
  [1, -1],
];

/** A Catmull-Rom curve: smooth, and it passes through every given point. */
function smooth(points: readonly Point[]): Point[] {
  const first = points[0];
  if (!first || points.length < 3) return [...points];
  const out: Point[] = [first];
  for (let i = 0; i + 1 < points.length; i++) {
    const p0 = points[Math.max(0, i - 1)] as Point;
    const p1 = points[i] as Point;
    const p2 = points[i + 1] as Point;
    const p3 = points[Math.min(points.length - 1, i + 2)] as Point;
    for (let k = 1; k <= CURVE_PIECES; k++) {
      const t = k / CURVE_PIECES;
      const at = (axis: 0 | 1) =>
        0.5 *
        (2 * p1[axis] +
          (p2[axis] - p0[axis]) * t +
          (2 * p0[axis] - 5 * p1[axis] + 4 * p2[axis] - p3[axis]) * t * t +
          (3 * p1[axis] - p0[axis] - 3 * p2[axis] + p3[axis]) * t * t * t);
      out.push([at(0), at(1)]);
    }
  }
  return out;
}

/**
 * Hand-drawn scribbles: wanders from module to neighbouring module, corners
 * included, and draws each walk as one wobbly line. A step between two
 * neighbours never comes near a third module's centre, so the line is free to
 * go wherever the dark modules lead.
 */
export const doodle: Concept = {
  name: "doodle",
  draw({ size, strokeWidth, dotWidth, rng, needsInk }) {
    const visited = new Uint8Array(size * size);
    const open = (x: number, y: number) => needsInk(x, y) && visited[y * size + x] === 0;
    const marks: Mark[] = [];

    const walk = (startX: number, startY: number): void => {
      const limit = MIN_RUN + rng.int(MAX_RUN - MIN_RUN + 1);
      const cells: Point[] = [];
      let x = startX;
      let y = startY;
      let heading: Point | undefined;
      for (;;) {
        visited[y * size + x] = 1;
        cells.push([x, y]);
        if (cells.length >= limit) break;
        const ways = HEADINGS.filter(([dx, dy]) => open(x + dx, y + dy));
        if (ways.length === 0) break;
        const ahead = heading && ways.find((w) => w[0] === heading?.[0] && w[1] === heading?.[1]);
        heading =
          ahead && rng.next() < KEEP_HEADING ? ahead : (ways[rng.int(ways.length)] as Point);
        x += heading[0];
        y += heading[1];
      }
      const points = cells.map(
        ([cx, cy]): Point => [
          cx + 0.5 + rng.range(-JITTER, JITTER),
          cy + 0.5 + rng.range(-JITTER, JITTER),
        ],
      );
      const width = points.length === 1 ? dotWidth : strokeWidth;
      marks.push({ type: "stroke", width, points: smooth(points) });
    };

    // Start at loose ends first, so walks run along chains instead of cutting them in two.
    for (const looseEndsOnly of [true, false]) {
      for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
          if (!open(x, y)) continue;
          const exits = HEADINGS.filter(([dx, dy]) => open(x + dx, y + dy)).length;
          if (!looseEndsOnly || exits <= 1) walk(x, y);
        }
      }
    }
    return marks;
  },
};
