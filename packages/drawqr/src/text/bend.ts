import { CENTRE_MARGIN } from "../geom/inkIndex.js";
import { type Point, pathLength, resample, simplify } from "../geom/point.js";
import type { BitMatrix } from "../qr/bitMatrix.js";

/** Spacing of the points a stroke is examined at, in modules. */
const STEP = 0.1;
/** Extra clearance so the chord between two points on a circle stays out of it. */
const SLACK = 0.03;
/** Points closer than this to the line through their neighbours are dropped from the result. */
const SIMPLIFY = 0.01;
/** A point counts as bent when it has to move at least this far, in modules. Less is not visible. */
const BENT_DISTANCE = 0.15;
/** A stroke moved out of one circle can land in the next; this bounds the retries. */
const MAX_PASSES = 3;

export interface BentText {
  readonly strokes: Point[][];
  /** Share of the stroke length that had to move visibly to clear a light centre. */
  readonly bentRatio: number;
}

interface Circle {
  readonly cell: number;
  readonly x: number;
  readonly y: number;
}

/** The point where the segment from `inside` to `outside` leaves the circle. */
function crossing(inside: Point, outside: Point, c: Circle, radius: number): Point {
  const dx = outside[0] - inside[0];
  const dy = outside[1] - inside[1];
  const fx = inside[0] - c.x;
  const fy = inside[1] - c.y;
  const a = dx * dx + dy * dy;
  const b = 2 * (fx * dx + fy * dy);
  const k = fx * fx + fy * fy - radius * radius;
  const t = (-b + Math.sqrt(Math.max(0, b * b - 4 * a * k))) / (2 * a);
  return [inside[0] + dx * t, inside[1] + dy * t];
}

/** Points along the shorter way round the circle from `from` to `to`, ends included. */
function arc(from: Point, to: Point, c: Circle, radius: number): Point[] {
  const start = Math.atan2(from[1] - c.y, from[0] - c.x);
  let sweep = Math.atan2(to[1] - c.y, to[0] - c.x) - start;
  if (sweep > Math.PI) sweep -= 2 * Math.PI;
  if (sweep <= -Math.PI) sweep += 2 * Math.PI;
  const pieces = Math.max(1, Math.ceil((Math.abs(sweep) * radius) / STEP));
  const points: Point[] = [];
  for (let i = 0; i <= pieces; i++) {
    const angle = start + (sweep * i) / pieces;
    points.push([c.x + Math.cos(angle) * radius, c.y + Math.sin(angle) * radius]);
  }
  return points;
}

/**
 * Moves strokes off the centres of light modules. Around each light centre
 * there is a circle the ink must stay out of. Where a stroke enters one, the
 * part inside is replaced by the shorter way round its edge; a stroke that
 * ends inside is cut at the edge. The circles of neighbouring modules never
 * touch, so a detour never runs into another circle.
 */
export function bendText(
  strokes: readonly (readonly Point[])[],
  strokeWidth: number,
  matrix: BitMatrix,
): BentText {
  const radius = strokeWidth / 2 + CENTRE_MARGIN + SLACK;
  // Everything below relies on a circle staying inside its own module.
  if (!(radius < 0.5)) throw new RangeError("stroke too wide to pass between module centres");
  const size = matrix.size;

  /** The light centre whose circle contains `p`, if any. There is at most one. */
  const circleAt = (p: Point): Circle | undefined => {
    const mx = Math.floor(p[0]);
    const my = Math.floor(p[1]);
    if (mx < 0 || my < 0 || mx >= size || my >= size || matrix.get(mx, my)) return undefined;
    if (Math.hypot(p[0] - mx - 0.5, p[1] - my - 0.5) >= radius - 1e-9) return undefined;
    return { cell: my * size + mx, x: mx + 0.5, y: my + 0.5 };
  };

  /** Slides a stroke that lies wholly inside a circle out of it, keeping its shape. */
  const slideOut = (points: readonly Point[], c: Circle): Point[] => {
    const mx = points.reduce((sum, p) => sum + p[0], 0) / points.length - c.x;
    const my = points.reduce((sum, p) => sum + p[1], 0) / points.length - c.y;
    const length = Math.hypot(mx, my);
    const dir: Point = length > 1e-6 ? [mx / length, my / length] : [0, -1];
    const reach = Math.min(...points.map((p) => (p[0] - c.x) * dir[0] + (p[1] - c.y) * dir[1]));
    const shift = radius - reach + 1e-6;
    return points.map((p) => [p[0] + dir[0] * shift, p[1] + dir[1] * shift]);
  };

  /** One pass over a stroke. Returns the new points and whether anything changed. */
  const detour = (points: readonly Point[]): { points: Point[]; changed: boolean } => {
    const circles = points.map(circleAt);
    const first = circles[0];
    if (first && circles.every((c) => c?.cell === first.cell)) {
      return { points: slideOut(points, first), changed: true };
    }
    const out: Point[] = [];
    let changed = false;
    for (let i = 0; i < points.length; i++) {
      const circle = circles[i];
      if (!circle) {
        out.push(points[i] as Point);
        continue;
      }
      let end = i;
      while (circles[end + 1]?.cell === circle.cell) end++;
      const before = points[i - 1];
      const after = points[end + 1];
      const entry = before && crossing(points[i] as Point, before, circle, radius);
      const exit = after && crossing(points[end] as Point, after, circle, radius);
      if (entry && exit) out.push(...arc(entry, exit, circle, radius));
      else if (entry) out.push(entry);
      else if (exit) out.push(exit);
      changed = true;
      i = end;
    }
    return { points: out, changed };
  };

  let moved = 0;
  let total = 0;
  const bent = strokes.map((stroke) => {
    const original = resample(stroke, STEP);
    if (original.length === 0) return [];
    const length = Math.max(pathLength(original), STEP);
    total += length;
    const deep = original.filter((p) => {
      const circle = circleAt(p);
      return circle && Math.hypot(p[0] - circle.x, p[1] - circle.y) < radius - BENT_DISTANCE;
    }).length;
    moved += length * (deep / original.length);

    let points: Point[] = original;
    for (let pass = 0; pass < MAX_PASSES; pass++) {
      const result = detour(points);
      points = result.points;
      if (!result.changed) break;
    }
    return simplify(points, SIMPLIFY);
  });
  return { strokes: bent, bentRatio: total === 0 ? 0 : moved / total };
}
