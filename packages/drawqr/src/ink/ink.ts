import { DrawQrError } from "../errors.js";
import { type Box, type Point, resample } from "../geom/point.js";
import type { SymbolLayout } from "../qr/symbolLayout.js";

/** One line of a drawing the caller has already placed. */
export interface InkStroke {
  /** In the units of `Ink.size`. A single point is a dot. */
  readonly points: readonly Point[];
  /** Line width, in the same units. */
  readonly width: number;
  /** Strokes that share a colour share a name; `toSvg` gives the name its colour. */
  readonly group?: string;
}

/**
 * Lines that stay where they are: pen input, logos, or words laid out by the
 * caller. The symbol grows with its data, so positions are given on a sheet
 * of a fixed size and scaled to the symbol, like an SVG `viewBox`.
 */
export interface Ink {
  /** Side of the square sheet the points were measured on. It covers the symbol without the quiet zone. */
  readonly size: number;
  readonly strokes: readonly InkStroke[];
}

/** Thinner lines than this, in modules, do not stay solid on a module centre. */
const MIN_INK_WIDTH = 0.4;
/** Modules from the centre of a pattern to its edge. */
const FINDER_REACH = 3.5;
const ALIGNMENT_REACH = 2.5;
/** Spacing, in modules, at which a line is checked against the patterns. */
const CHECK_STEP = 0.25;
/** Absorbs rounding when a sheet is scaled to the symbol. */
const TOLERANCE = 1e-9;

function invalid(message: string): DrawQrError {
  return new DrawQrError("INVALID_OPTION", message);
}

/**
 * The patterns scanners locate a symbol by: the three finders and the
 * alignment pattern nearest the fourth corner. With ink on that one, jsQR read
 * 4 of 48 renders. Larger symbols have more alignment patterns further in;
 * those may be covered, as they are by text, and the scan rate does not drop.
 */
function landmarks(layout: SymbolLayout): { x: number; y: number; reach: number }[] {
  const corner = layout.alignments.at(-1);
  return [
    ...layout.finders.map(({ x, y }) => ({ x: x + 0.5, y: y + 0.5, reach: FINDER_REACH })),
    ...(corner ? [{ x: corner.x + 0.5, y: corner.y + 0.5, reach: ALIGNMENT_REACH }] : []),
  ];
}

/**
 * Scales the strokes to module units. Ink that leaves the symbol or covers a
 * corner pattern is refused rather than clipped: only the caller knows
 * whether to move it, shrink it or cut it.
 */
export function placeInk(ink: Ink | undefined, layout: SymbolLayout): InkStroke[] {
  if (!ink) return [];
  if (!(ink.size > 0 && Number.isFinite(ink.size))) {
    throw invalid("ink.size must be a positive number");
  }
  const { size } = layout;
  const scale = size / ink.size;
  const patterns = landmarks(layout);
  const placed: InkStroke[] = [];
  for (const [i, stroke] of ink.strokes.entries()) {
    const width = stroke.width * scale;
    if (!(width >= MIN_INK_WIDTH - TOLERANCE && Number.isFinite(width))) {
      throw invalid(`ink stroke ${i} must be at least ${MIN_INK_WIDTH} modules wide`);
    }
    if (stroke.points.length === 0) continue;
    const reach = width / 2;
    const points = stroke.points.map(([x, y]): Point => [x * scale, y * scale]);
    const inside = (v: number) => v - reach >= -TOLERANCE && v + reach <= size + TOLERANCE;
    if (!points.every(([x, y]) => inside(x) && inside(y))) {
      throw invalid(`ink stroke ${i} leaves the symbol`);
    }
    const covers = resample(points, CHECK_STEP).some(([x, y]) =>
      patterns.some((pattern) => {
        const near = pattern.reach + reach - TOLERANCE;
        return Math.abs(x - pattern.x) < near && Math.abs(y - pattern.y) < near;
      }),
    );
    if (covers) throw invalid(`ink stroke ${i} covers a corner pattern`);
    placed.push({ ...stroke, points, width });
  }
  return placed;
}

/** The box around each stroke, so that pictures keep off it. */
export function inkBoxes(strokes: readonly InkStroke[]): Box[] {
  return strokes.map(({ points, width }) => {
    const xs = points.map(([x]) => x);
    const ys = points.map(([, y]) => y);
    const reach = width / 2;
    return {
      x0: Math.min(...xs) - reach,
      y0: Math.min(...ys) - reach,
      x1: Math.max(...xs) + reach,
      y1: Math.max(...ys) + reach,
    };
  });
}
