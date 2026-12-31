import type { Point } from "../geom/point.js";
import type { TextLine } from "./strokeSource.js";

/** Distance between baselines, in em. */
const LINE_PITCH = 1.15;
/** Modules kept clear between the text and the edge of the symbol. */
const EDGE_MARGIN = 1;
/** Rows and columns a finder pattern occupies, with its separator and one module of air. */
const FINDER_ZONE = 9;
/** Upper bound on the em size as a share of the symbol, so one letter does not fill it. */
const MAX_EM_SHARE = 0.5;

/** A rectangle in module units. */
export interface Box {
  readonly x0: number;
  readonly y0: number;
  readonly x1: number;
  readonly y1: number;
}

export interface PlacedText {
  /** Strokes in module coordinates. */
  readonly strokes: readonly (readonly Point[])[];
  /** Height of one em, in modules. */
  readonly letterSize: number;
  /** The ink box of each line that has ink. */
  readonly lineBoxes: readonly Box[];
}

interface LineInk {
  readonly strokes: readonly (readonly Point[])[];
  readonly baseline: number;
  readonly box: Box;
}

function inkOf(line: TextLine, baseline: number): LineInk | undefined {
  let x0 = Number.POSITIVE_INFINITY;
  let y0 = Number.POSITIVE_INFINITY;
  let x1 = Number.NEGATIVE_INFINITY;
  let y1 = Number.NEGATIVE_INFINITY;
  for (const stroke of line.strokes) {
    for (const [x, y] of stroke) {
      x0 = Math.min(x0, x);
      x1 = Math.max(x1, x);
      y0 = Math.min(y0, y + baseline);
      y1 = Math.max(y1, y + baseline);
    }
  }
  if (x0 > x1) return undefined;
  return { strokes: line.strokes, baseline, box: { x0, y0, x1, y1 } };
}

/**
 * Scales the lines to the largest size that fits and centres them in the
 * symbol. Rows that pass the finder patterns get a narrower span, mirrored on
 * both sides so that lines stay centred on one axis.
 */
export function layoutText(
  lines: readonly TextLine[],
  size: number,
  strokeWidth: number,
): PlacedText {
  const inked = lines
    .map((line, i) => inkOf(line, i * LINE_PITCH))
    .filter((ink): ink is LineInk => ink !== undefined);
  if (inked.length === 0) return { strokes: [], letterSize: 0, lineBoxes: [] };

  const top = Math.min(...inked.map((ink) => ink.box.y0));
  const bottom = Math.max(...inked.map((ink) => ink.box.y1));
  const pad = strokeWidth / 2;
  const middle = size / 2;

  /** Where the block's top edge sits for a given scale. */
  const originY = (scale: number) => middle - ((bottom - top) * scale) / 2;

  const fits = (scale: number): boolean => {
    const oy = originY(scale);
    if (oy - pad < EDGE_MARGIN) return false;
    for (const { box } of inked) {
      const y0 = oy + (box.y0 - top) * scale - pad;
      const y1 = oy + (box.y1 - top) * scale + pad;
      const besideFinder = y0 < FINDER_ZONE || y1 > size - FINDER_ZONE;
      const inset = besideFinder ? FINDER_ZONE : EDGE_MARGIN;
      if ((box.x1 - box.x0) * scale + pad * 2 > size - inset * 2) return false;
    }
    return true;
  };

  let low = 0;
  let high = size * MAX_EM_SHARE;
  if (!fits(high)) {
    for (let i = 0; i < 40; i++) {
      const mid = (low + high) / 2;
      if (fits(mid)) low = mid;
      else high = mid;
    }
  } else {
    low = high;
  }
  const scale = low;
  const oy = originY(scale);

  const strokes: Point[][] = [];
  const lineBoxes: Box[] = [];
  for (const { strokes: lineStrokes, baseline, box } of inked) {
    const dx = middle - ((box.x0 + box.x1) / 2) * scale;
    const dy = oy + (baseline - top) * scale;
    for (const stroke of lineStrokes) {
      strokes.push(stroke.map(([x, y]) => [x * scale + dx, y * scale + dy]));
    }
    lineBoxes.push({
      x0: box.x0 * scale + dx - pad,
      y0: oy + (box.y0 - top) * scale - pad,
      x1: box.x1 * scale + dx + pad,
      y1: oy + (box.y1 - top) * scale + pad,
    });
  }
  return { strokes, letterSize: scale, lineBoxes };
}

/**
 * Ink length per area of the densest line, in modules per square module.
 * Strokes one module apart give about 0.6; above that, neighbours start to merge.
 */
export function inkDensity(placed: PlacedText): number {
  if (placed.letterSize === 0) return 0;
  let densest = 0;
  for (const box of placed.lineBoxes) {
    let length = 0;
    for (const stroke of placed.strokes) {
      for (let i = 1; i < stroke.length; i++) {
        const a = stroke[i - 1] as Point;
        const b = stroke[i] as Point;
        const midY = (a[1] + b[1]) / 2;
        const midX = (a[0] + b[0]) / 2;
        if (midY >= box.y0 && midY <= box.y1 && midX >= box.x0 && midX <= box.x1) {
          length += Math.hypot(b[0] - a[0], b[1] - a[1]);
        }
      }
    }
    // A line of flat glyphs has almost no height; count at least half an em.
    const height = Math.max(box.y1 - box.y0, placed.letterSize / 2);
    densest = Math.max(densest, length / ((box.x1 - box.x0) * height));
  }
  return densest;
}
