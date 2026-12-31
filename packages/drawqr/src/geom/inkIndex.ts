import { distanceToSegment, type Point } from "./point.js";
import type { Area, Gap, Mark } from "./shapes.js";

/**
 * How far around a module centre the ink must agree with the module. A dark
 * module needs ink on the centre and on four points this far from it; a light
 * module needs all five to be empty.
 */
export const CENTRE_MARGIN = 0.08;

/** What the ink looks like around one module centre. */
export type CentreState = "ink" | "clear" | "mixed";

interface Segment {
  readonly a: Point;
  readonly b: Point;
  readonly reach: number;
}

interface Bucket {
  readonly segments: Segment[];
  readonly areas: Area[];
}

/** True when `(x, y)` is inside the rings under the non-zero winding rule. */
export function insideRings(rings: Area["rings"], x: number, y: number): boolean {
  let winding = 0;
  for (const ring of rings) {
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const a = ring[j] as Point;
      const b = ring[i] as Point;
      if (a[1] <= y === b[1] <= y) continue;
      const cross = (b[0] - a[0]) * (y - a[1]) - (x - a[0]) * (b[1] - a[1]);
      if (b[1] > a[1] ? cross > 0 : cross < 0) winding += b[1] > a[1] ? 1 : -1;
    }
  }
  return winding !== 0;
}

/**
 * Answers "is there ink at this point?" for a set of marks and gaps. Marks are
 * bucketed by module so a query only looks at nearby geometry.
 */
export class InkIndex {
  private readonly size: number;
  private readonly buckets: (Bucket | undefined)[];
  private readonly gaps = new Map<number, Gap>();

  constructor(size: number) {
    this.size = size;
    this.buckets = new Array(size * size);
  }

  add(mark: Mark): void {
    if (mark.type === "area") {
      let minX = Number.POSITIVE_INFINITY;
      let minY = Number.POSITIVE_INFINITY;
      let maxX = Number.NEGATIVE_INFINITY;
      let maxY = Number.NEGATIVE_INFINITY;
      for (const ring of mark.rings) {
        for (const [x, y] of ring) {
          minX = Math.min(minX, x);
          minY = Math.min(minY, y);
          maxX = Math.max(maxX, x);
          maxY = Math.max(maxY, y);
        }
      }
      this.eachBucket(minX, minY, maxX, maxY, (bucket) => bucket.areas.push(mark));
      return;
    }
    const reach = mark.width / 2;
    const first = mark.points[0];
    if (!first) return;
    // A single point still leaves a dot, because caps are round.
    for (let i = mark.points.length === 1 ? 0 : 1; i < mark.points.length; i++) {
      const a = mark.points[Math.max(0, i - 1)] as Point;
      const b = mark.points[i] as Point;
      const segment = { a, b, reach };
      this.eachBucket(
        Math.min(a[0], b[0]) - reach,
        Math.min(a[1], b[1]) - reach,
        Math.max(a[0], b[0]) + reach,
        Math.max(a[1], b[1]) + reach,
        (bucket) => bucket.segments.push(segment),
      );
    }
  }

  /** Registers a gap. Gaps are centred on modules, so one per module is enough. */
  addGap(gap: Gap): void {
    this.gaps.set(Math.floor(gap.y) * this.size + Math.floor(gap.x), gap);
  }

  /** Whether the point is covered by ink once gaps are removed. */
  inked(x: number, y: number): boolean {
    const cx = Math.floor(x);
    const cy = Math.floor(y);
    if (cx < 0 || cy < 0 || cx >= this.size || cy >= this.size) return false;
    const gap = this.gaps.get(cy * this.size + cx);
    if (gap && Math.hypot(x - gap.x, y - gap.y) <= gap.radius) return false;
    const bucket = this.buckets[cy * this.size + cx];
    if (!bucket) return false;
    for (const s of bucket.segments) {
      if (distanceToSegment([x, y], s.a, s.b) <= s.reach) return true;
    }
    for (const area of bucket.areas) {
      if (insideRings(area.rings, x, y)) return true;
    }
    return false;
  }

  /** Samples the centre of module `(x, y)` and four points around it. */
  centre(x: number, y: number): CentreState {
    const cx = x + 0.5;
    const cy = y + 0.5;
    const m = CENTRE_MARGIN;
    const hits =
      Number(this.inked(cx, cy)) +
      Number(this.inked(cx - m, cy)) +
      Number(this.inked(cx + m, cy)) +
      Number(this.inked(cx, cy - m)) +
      Number(this.inked(cx, cy + m));
    return hits === 5 ? "ink" : hits === 0 ? "clear" : "mixed";
  }

  private eachBucket(
    minX: number,
    minY: number,
    maxX: number,
    maxY: number,
    visit: (bucket: Bucket) => void,
  ): void {
    const x0 = Math.max(0, Math.floor(minX));
    const y0 = Math.max(0, Math.floor(minY));
    const x1 = Math.min(this.size - 1, Math.floor(maxX));
    const y1 = Math.min(this.size - 1, Math.floor(maxY));
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const i = y * this.size + x;
        let bucket = this.buckets[i];
        if (!bucket) {
          bucket = { segments: [], areas: [] };
          this.buckets[i] = bucket;
        }
        visit(bucket);
      }
    }
  }
}
