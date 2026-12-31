/** A position in em units, `y` growing downward. */
export type Point = readonly [number, number];

/** One drawing command of a glyph outline, as HarfBuzz reports it: font units, `y` up. */
export interface OutlineCommand {
  readonly type: string;
  readonly values: readonly number[];
}

/** Straight pieces per curve. Glyph curves are short, so a few are enough. */
const CURVE_PIECES = 8;

/**
 * Turns a glyph outline into closed rings of straight segments, scaled to em
 * units and flipped so that `y` grows downward.
 */
export function outlineRings(commands: readonly OutlineCommand[], unitsPerEm: number): Point[][] {
  const rings: Point[][] = [];
  let ring: Point[] = [];
  let at: Point = [0, 0];
  const point = (x = 0, y = 0): Point => [x / unitsPerEm, -y / unitsPerEm];
  const close = () => {
    if (ring.length >= 3) rings.push(ring);
    ring = [];
  };
  for (const { type, values: v } of commands) {
    if (type === "M") {
      close();
      at = point(v[0], v[1]);
      ring.push(at);
    } else if (type === "L") {
      at = point(v[0], v[1]);
      ring.push(at);
    } else if (type === "Q" || type === "C") {
      const from = at;
      const c1 = point(v[0], v[1]);
      const c2 = type === "C" ? point(v[2], v[3]) : c1;
      const to = type === "C" ? point(v[4], v[5]) : point(v[2], v[3]);
      for (let i = 1; i <= CURVE_PIECES; i++) {
        const t = i / CURVE_PIECES;
        const u = 1 - t;
        const blend = (axis: 0 | 1) =>
          type === "C"
            ? u * u * u * from[axis] +
              3 * u * u * t * c1[axis] +
              3 * u * t * t * c2[axis] +
              t * t * t * to[axis]
            : u * u * from[axis] + 2 * u * t * c1[axis] + t * t * to[axis];
        ring.push([blend(0), blend(1)]);
      }
      at = to;
    } else if (type === "Z") {
      close();
    }
  }
  close();
  return rings;
}
