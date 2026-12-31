import type { Point } from "./outline.js";

/** Pixels per em when a glyph is rasterised. Thin pen strokes are still several pixels wide. */
const RESOLUTION = 128;
/** Empty pixels kept around the glyph so every inked pixel has eight neighbours. */
const PADDING = 2;
/**
 * Branches that end in the open and are shorter than this many pixels are
 * thinning artefacts. A blunt stroke end forks towards its two corners, and
 * the forks are as long as the stroke is thick, so the limit also grows with
 * the thickest part of the glyph.
 */
const MIN_SPUR = 6;
/** Links between two junction pixels this short are part of one crossing, not a line. */
const JUNCTION_LINK = 3;
/** Each pixel of a line is averaged with this many neighbours on either side, which evens out staircases. */
const SMOOTHING = 2;
/** After smoothing, points within this many pixels of a straight line are dropped. */
const SIMPLIFY = 0.4;

/** Offsets of the eight neighbours, clockwise from north. */
const AROUND: readonly (readonly [number, number])[] = [
  [0, -1],
  [1, -1],
  [1, 0],
  [1, 1],
  [0, 1],
  [-1, 1],
  [-1, 0],
  [-1, -1],
];

/** A bitmap of the glyph with the origin of its top-left pixel in em units. */
interface Raster {
  readonly width: number;
  readonly height: number;
  readonly pixels: Uint8Array;
  readonly originX: number;
  readonly originY: number;
}

/** Fills the rings under the non-zero winding rule, sampling each pixel at its centre. */
function rasterise(rings: readonly (readonly Point[])[]): Raster | undefined {
  let x0 = Number.POSITIVE_INFINITY;
  let y0 = Number.POSITIVE_INFINITY;
  let x1 = Number.NEGATIVE_INFINITY;
  let y1 = Number.NEGATIVE_INFINITY;
  for (const ring of rings) {
    for (const [x, y] of ring) {
      x0 = Math.min(x0, x);
      y0 = Math.min(y0, y);
      x1 = Math.max(x1, x);
      y1 = Math.max(y1, y);
    }
  }
  if (!(x0 <= x1)) return undefined;
  const originX = Math.floor(x0 * RESOLUTION) - PADDING;
  const originY = Math.floor(y0 * RESOLUTION) - PADDING;
  const width = Math.ceil(x1 * RESOLUTION) - originX + PADDING;
  const height = Math.ceil(y1 * RESOLUTION) - originY + PADDING;
  const pixels = new Uint8Array(width * height);

  for (let row = 0; row < height; row++) {
    const y = (originY + row + 0.5) / RESOLUTION;
    const crossings: { x: number; step: number }[] = [];
    for (const ring of rings) {
      for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        const a = ring[j] as Point;
        const b = ring[i] as Point;
        if (a[1] <= y === b[1] <= y) continue;
        const x = a[0] + ((y - a[1]) / (b[1] - a[1])) * (b[0] - a[0]);
        crossings.push({ x: x * RESOLUTION - originX, step: b[1] > a[1] ? 1 : -1 });
      }
    }
    crossings.sort((p, q) => p.x - q.x);
    let winding = 0;
    for (let i = 0; i + 1 < crossings.length; i++) {
      winding += (crossings[i] as { step: number }).step;
      if (winding === 0) continue;
      const from = Math.max(0, Math.ceil((crossings[i] as { x: number }).x - 0.5));
      const to = Math.min(width - 1, Math.floor((crossings[i + 1] as { x: number }).x - 0.5));
      for (let col = from; col <= to; col++) pixels[row * width + col] = 1;
    }
  }
  return { width, height, pixels, originX, originY };
}

/**
 * Zhang–Suen thinning: peels the shape from both sides until a one-pixel line
 * is left. Returns how many rounds it took, which is about half the width of
 * the thickest part in pixels.
 */
function thin({ width, height, pixels }: Raster): number {
  const at = (x: number, y: number) => pixels[y * width + x] as number;
  const doomed: number[] = [];
  let rounds = 0;
  for (let changed = true; changed; rounds++) {
    changed = false;
    for (const phase of [0, 1]) {
      doomed.length = 0;
      for (let y = 1; y < height - 1; y++) {
        for (let x = 1; x < width - 1; x++) {
          if (at(x, y) === 0) continue;
          const n = AROUND.map(([dx, dy]) => at(x + dx, y + dy));
          const count = n.reduce((sum, v) => sum + v, 0);
          if (count < 2 || count > 6) continue;
          let turns = 0;
          for (let i = 0; i < 8; i++) if (n[i] === 0 && n[(i + 1) % 8] === 1) turns++;
          if (turns !== 1) continue;
          const [north, , east, , south, , west] = n as [
            number,
            number,
            number,
            number,
            number,
            number,
            number,
            number,
          ];
          const keep =
            phase === 0
              ? north * east * south !== 0 || east * south * west !== 0
              : north * east * west !== 0 || north * south * west !== 0;
          if (!keep) doomed.push(y * width + x);
        }
      }
      for (const index of doomed) pixels[index] = 0;
      if (doomed.length > 0) changed = true;
    }
  }

  // Thinning leaves two-pixel steps on diagonals. Removing the corner pixel of
  // each step makes every line pixel have exactly two neighbours.
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      if (at(x, y) === 0) continue;
      const n = at(x, y - 1);
      const e = at(x + 1, y);
      const s = at(x, y + 1);
      const w = at(x - 1, y);
      const corner =
        (n && e && !at(x - 1, y + 1) && !s && !w) ||
        (e && s && !at(x - 1, y - 1) && !n && !w) ||
        (s && w && !at(x + 1, y - 1) && !n && !e) ||
        (w && n && !at(x + 1, y + 1) && !s && !e);
      if (corner) pixels[y * width + x] = 0;
    }
  }
  return rounds;
}

/** Straightens a pixel path (Ramer–Douglas–Peucker). */
function simplify(points: readonly Point[], tolerance: number): Point[] {
  if (points.length <= 2) return [...points];
  const keep = new Uint8Array(points.length);
  keep[0] = 1;
  keep[points.length - 1] = 1;
  const stack: [number, number][] = [[0, points.length - 1]];
  for (let span = stack.pop(); span; span = stack.pop()) {
    const [first, last] = span;
    const a = points[first] as Point;
    const b = points[last] as Point;
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
    let worst = 0;
    let index = -1;
    for (let i = first + 1; i < last; i++) {
      const p = points[i] as Point;
      const d =
        length === 0
          ? Math.hypot(p[0] - a[0], p[1] - a[1])
          : Math.abs((b[0] - a[0]) * (a[1] - p[1]) - (a[0] - p[0]) * (b[1] - a[1])) / length;
      if (d > worst) {
        worst = d;
        index = i;
      }
    }
    if (index >= 0 && worst > tolerance) {
      keep[index] = 1;
      stack.push([first, index], [index, last]);
    }
  }
  return points.filter((_, i) => keep[i] === 1);
}

/** Follows the thinned lines and returns them as pixel paths. */
function trace({ width, height, pixels }: Raster, spur: number): number[][] {
  const neighbours = (index: number): number[] => {
    const x = index % width;
    const y = (index - x) / width;
    const found: number[] = [];
    for (const [dx, dy] of AROUND) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
      if (pixels[ny * width + nx] === 1) found.push(ny * width + nx);
    }
    return found;
  };

  const degree = new Uint8Array(width * height);
  for (let i = 0; i < pixels.length; i++) if (pixels[i] === 1) degree[i] = neighbours(i).length;

  const paths: number[][] = [];
  const walked = new Uint8Array(width * height);
  const seenEdges = new Set<string>();

  // Lines that start at an end or a junction.
  for (let start = 0; start < pixels.length; start++) {
    if (pixels[start] !== 1 || degree[start] === 2) continue;
    if (degree[start] === 0) {
      paths.push([start]);
      continue;
    }
    for (const first of neighbours(start)) {
      const path = [start, first];
      let previous = start;
      let current = first;
      while (degree[current] === 2) {
        if (walked[current] === 1) break;
        walked[current] = 1;
        const next = neighbours(current).find((n) => n !== previous);
        if (next === undefined) break;
        previous = current;
        current = next;
        path.push(current);
      }
      const end = path[path.length - 1] as number;
      if (degree[end] === 2) continue; // Already walked from its other end.
      const key = `${Math.min(start, end)}:${Math.max(start, end)}:${path.length}`;
      if (path.length === 2 || start === end) {
        if (seenEdges.has(key)) continue;
        seenEdges.add(key);
      }
      paths.push(path);
    }
  }

  // What is left are closed loops with no end and no junction.
  for (let start = 0; start < pixels.length; start++) {
    if (pixels[start] !== 1 || degree[start] !== 2 || walked[start] === 1) continue;
    const path = [start];
    walked[start] = 1;
    let previous = -1;
    let current = start;
    for (;;) {
      const next = neighbours(current).find(
        (n) => n !== previous && (walked[n] === 0 || n === start),
      );
      if (next === undefined) break;
      path.push(next);
      if (next === start) break;
      walked[next] = 1;
      previous = current;
      current = next;
    }
    paths.push(path);
  }

  return paths.filter((path) => {
    if (path.length === 1) return true;
    const head = degree[path[0] as number] as number;
    const tail = degree[path[path.length - 1] as number] as number;
    if (head >= 3 && tail >= 3) return path.length >= JUNCTION_LINK;
    const dangling = (head === 1 && tail >= 3) || (tail === 1 && head >= 3);
    return !dangling || path.length >= spur;
  });
}

/**
 * The centre lines of a filled shape: what a pen would have drawn to make it.
 * Line weight and brush texture are lost; only the skeleton remains.
 */
export function centreLines(rings: readonly (readonly Point[])[]): Point[][] {
  const raster = rasterise(rings);
  if (!raster) return [];
  const rounds = thin(raster);
  return trace(raster, Math.max(MIN_SPUR, rounds + 2)).map((path) => {
    const pixels = path.map((index): Point => {
      const x = index % raster.width;
      const y = (index - x) / raster.width;
      return [x, y];
    });
    const closed = pixels.length > 2 && path[0] === path[path.length - 1];
    const smooth = pixels.map((point, i): Point => {
      // The ends of an open line stay put; a loop wraps around.
      const reach = closed ? SMOOTHING : Math.min(SMOOTHING, i, pixels.length - 1 - i);
      if (reach === 0) return point;
      let x = 0;
      let y = 0;
      for (let k = -reach; k <= reach; k++) {
        const ring = pixels.length - 1;
        const j = closed ? (((i + k) % ring) + ring) % ring : i + k;
        x += (pixels[j] as Point)[0];
        y += (pixels[j] as Point)[1];
      }
      return [x / (2 * reach + 1), y / (2 * reach + 1)];
    });
    if (closed) smooth[smooth.length - 1] = smooth[0] as Point;
    return simplify(smooth, SIMPLIFY).map(
      ([x, y]): Point => [
        (x + 0.5 + raster.originX) / RESOLUTION,
        (y + 0.5 + raster.originY) / RESOLUTION,
      ],
    );
  });
}
