import type { Concept } from "./concepts/concept.js";
import { doodle } from "./concepts/doodle.js";
import type { Drawing } from "./drawing.js";
import { DrawQrError } from "./errors.js";
import { fit } from "./fit/fit.js";
import { Target } from "./fit/target.js";
import { InkIndex } from "./geom/inkIndex.js";
import type { Point } from "./geom/point.js";
import { hashBytes, Rng } from "./geom/rng.js";
import { type Gap, type Mark, type Shape, toShape } from "./geom/shapes.js";
import { fillEdges } from "./ink/edges.js";
import { type Ink, type InkStroke, inkBoxes, placeInk } from "./ink/ink.js";
import { patternMarks } from "./patterns.js";
import type { Picture } from "./picture/picture.js";
import { placePictures } from "./picture/place.js";
import { wishForPictures } from "./picture/wishes.js";
import type { BitMatrix } from "./qr/bitMatrix.js";
import { BlockPlan } from "./qr/blockPlan.js";
import { planData } from "./qr/encode.js";
import { SymbolLayout } from "./qr/symbolLayout.js";
import type { Level } from "./qr/tables.js";
import { bendText } from "./text/bend.js";
import { inkDensity, layoutText, type PlacedText } from "./text/layout.js";
import type { StrokeSource } from "./text/strokeSource.js";
import { wishForText } from "./text/wishes.js";
import { utf8 } from "./utf8.js";
import { verify } from "./verify/verify.js";

/** Line widths, in modules, that stay solid on a centre and still pass between two. */
const MIN_STROKE_WIDTH = 0.4;
const MAX_STROKE_WIDTH = 0.6;
/**
 * Diameter of a mark that stands alone on one module. At 0.6 a blurred dot
 * read as light often enough to use up the error correction; at 0.8 it does
 * not, and the dot still stays clear of the neighbouring centres.
 */
const DOT_WIDTH = 0.8;
/** Radius of the hole cut where ink would cover a light centre. */
const GAP_RADIUS = 0.3;
/** In `auto` mode, text that would bend more than this share is kept straight and dotted instead. */
const AUTO_KEEP_RATIO = 0.05;
/** Below this em height, in modules, letters are hard to read. */
const MIN_LETTER_SIZE = 7;
/** Above this ink length per area, neighbouring strokes start to merge. */
const DENSE_LIMIT = 0.6;

/** How text is made to agree with the modules under it. */
export type Fit = "bend" | "keep";

/** Everything `createQr` takes. Only `data` is required. */
export interface QrInput {
  /** What the symbol encodes. A string is stored as UTF-8. */
  readonly data: string | Uint8Array;
  /** The visible words. Lines are separated with `\n`. */
  readonly text?: string;
  /** Turns `text` into strokes. Required when `text` is set. */
  readonly strokes?: StrokeSource;
  /** Strokes drawn exactly where they are given, next to or instead of `text`. */
  readonly ink?: Ink;
  /** How leftover modules are drawn. Defaults to `doodle`. */
  readonly concept?: Concept;
  /**
   * `"bend"` routes strokes around light modules. `"keep"` leaves strokes in
   * place and cuts a dot where a light module lies under them. `"auto"`, the
   * default, bends unless too much of the text would move. Ink follows the
   * same rule up to 0.6 modules wide; a wider line cannot pass between two
   * centres, so it always stays in place.
   */
  readonly fit?: Fit | "auto";
  /** Filled shapes to place among the modules. */
  readonly pictures?: readonly Picture[];
  /** How many pictures to place, cycling through `pictures`. Defaults to one of each. */
  readonly pictureCount?: number;
  /** Line width in modules, from 0.4 to 0.6. Defaults to 0.6. */
  readonly strokeWidth?: number;
  /** Error correction level. Defaults to `"L"`, which leaves the most room for artwork. */
  readonly level?: Level;
  /** QR version, 1 to 40. Defaults to the smallest that fits, but at least 6. */
  readonly version?: number;
  /** Decides every random choice. Defaults to a value derived from `data` and `text`. */
  readonly seed?: number;
}

/** A quality problem. The drawing is still valid and is returned. */
export type Warning = "TEXT_TOO_SMALL" | "STROKES_TOO_DENSE" | "TOO_MUCH_BENDING";

/** What `createQr` decided and how well the artwork fitted. */
export interface Report {
  /** Size of the encoded data. */
  readonly bytes: number;
  /** Capacity of the chosen version and level. */
  readonly maxBytes: number;
  readonly version: number;
  readonly level: Level;
  readonly mask: number;
  /** The seed that was used; pass it back to reproduce the drawing. */
  readonly seed: number;
  /** The mode that was actually used for the text. */
  readonly fit: Fit;
  /** Share of the text that has to move visibly for strokes to avoid light modules. */
  readonly bentRatio: number;
  /** Height of one em, in modules. 0 without text. */
  readonly letterSize: number;
  /** Pictures that found a place. */
  readonly pictures: number;
  readonly warnings: readonly Warning[];
}

/** A drawing without colours, and the report on how it was made. */
export interface QrResult {
  readonly drawing: Drawing;
  readonly report: Report;
}

interface Settings {
  readonly bytes: Uint8Array;
  readonly level: Level;
  readonly strokeWidth: number;
  readonly fit: Fit | "auto";
  readonly concept: Concept;
  readonly pictures: readonly Picture[];
  readonly pictureCount: number;
  readonly seed: number;
}

function invalid(message: string): DrawQrError {
  return new DrawQrError("INVALID_OPTION", message);
}

function readSettings(input: QrInput): Settings {
  const bytes = typeof input.data === "string" ? utf8(input.data) : input.data;
  if (!(bytes instanceof Uint8Array)) throw invalid("data must be a string or a Uint8Array");

  const level = input.level ?? "L";
  if (level !== "L" && level !== "M") throw invalid('level must be "L" or "M"');

  const strokeWidth = input.strokeWidth ?? MAX_STROKE_WIDTH;
  if (!(strokeWidth >= MIN_STROKE_WIDTH && strokeWidth <= MAX_STROKE_WIDTH)) {
    throw invalid(`strokeWidth must be from ${MIN_STROKE_WIDTH} to ${MAX_STROKE_WIDTH}`);
  }

  const fitMode = input.fit ?? "auto";
  if (fitMode !== "bend" && fitMode !== "keep" && fitMode !== "auto") {
    throw invalid('fit must be "bend", "keep" or "auto"');
  }

  const pictures = input.pictures ?? [];
  const pictureCount = input.pictureCount ?? pictures.length;
  if (!Number.isInteger(pictureCount) || pictureCount < 0) {
    throw invalid("pictureCount must be a non-negative integer");
  }

  if (input.text !== undefined && input.text !== "" && !input.strokes) {
    throw invalid("strokes is required when text is set");
  }
  if (input.seed !== undefined && !Number.isFinite(input.seed)) {
    throw invalid("seed must be a finite number");
  }
  const seed = input.seed ?? hashBytes(utf8(input.text ?? ""), hashBytes(bytes));

  return {
    bytes,
    level,
    strokeWidth,
    fit: fitMode,
    concept: input.concept ?? doodle,
    pictures,
    pictureCount,
    seed: seed >>> 0,
  };
}

async function readText(input: QrInput, size: number, strokeWidth: number): Promise<PlacedText> {
  if (!input.text || !input.strokes) return { strokes: [], letterSize: 0, lineBoxes: [] };
  const { lines, missing } = await input.strokes.read(input.text);
  if (missing.length > 0) {
    const unique = [...new Set(missing)];
    throw new DrawQrError("MISSING_GLYPH", `no strokes for: ${unique.join(" ")}`, unique);
  }
  return layoutText(lines, size, strokeWidth);
}

interface Resolved {
  readonly mode: Fit;
  readonly bentRatio: number;
  readonly strokes: readonly (readonly Point[])[];
}

/** Makes strokes of one width agree with the light modules under them, or leaves them for the gaps. */
function resolveStrokes(
  strokes: readonly (readonly Point[])[],
  width: number,
  matrix: BitMatrix,
  fitMode: Fit | "auto",
): Resolved {
  const bent = bendText(strokes, width, matrix);
  const automatic: Fit = bent.bentRatio > AUTO_KEEP_RATIO ? "keep" : "bend";
  const mode = fitMode === "auto" ? automatic : fitMode;
  return { mode, bentRatio: bent.bentRatio, strokes: mode === "bend" ? bent.strokes : strokes };
}

/** Ink as shapes, in the order it was given. */
function drawInk(ink: readonly InkStroke[], matrix: BitMatrix, fitMode: Fit | "auto"): Shape[] {
  // Lines of one width belong together: judged alone, a short one would bend or break at random.
  const modes = new Map<number, Fit>();
  const modeFor = (width: number): Fit => {
    if (width > MAX_STROKE_WIDTH) return "keep";
    const known = modes.get(width);
    if (known) return known;
    const alike = ink.filter((stroke) => stroke.width === width).map(({ points }) => points);
    const { mode } = resolveStrokes(alike, width, matrix, fitMode);
    modes.set(width, mode);
    return mode;
  };
  return ink.flatMap(({ points, width, group }) => {
    const mode = modeFor(width);
    const lines = mode === "bend" ? bendText([points], width, matrix).strokes : [points];
    return lines
      .filter((line) => line.length > 0)
      .map((line) => toShape({ type: "stroke", width, points: line }, "text", group));
  });
}

/** Cuts a hole wherever ink sits on the centre of a light module. */
function cutGaps(matrix: BitMatrix, index: InkIndex): Gap[] {
  const gaps: Gap[] = [];
  for (let y = 0; y < matrix.size; y++) {
    for (let x = 0; x < matrix.size; x++) {
      if (matrix.get(x, y) || index.centre(x, y) === "clear") continue;
      const gap = { x: x + 0.5, y: y + 0.5, radius: GAP_RADIUS };
      gaps.push(gap);
      index.addGap(gap);
    }
  }
  return gaps;
}

/** The quiet zone is the engine's: nothing a concept draws may leave the symbol. */
function requireInside(marks: readonly Mark[], size: number, concept: Concept): void {
  for (const mark of marks) {
    const reach = mark.type === "stroke" ? mark.width / 2 : 0;
    const points = mark.type === "stroke" ? mark.points : mark.rings.flat();
    for (const [x, y] of points) {
      if (!(x - reach >= 0 && y - reach >= 0 && x + reach <= size && y + reach <= size)) {
        throw new DrawQrError(
          "CONCEPT_INVALID",
          `concept "${concept.name}" drew outside the symbol at ${x},${y}`,
        );
      }
    }
  }
}

/**
 * Builds a drawing: encodes `data`, places text, ink and pictures, picks the
 * padding bits that suit them, resolves what still conflicts, and lets the
 * concept draw the rest. The result is checked at every module centre.
 */
export async function createQr(input: QrInput): Promise<QrResult> {
  const settings = readSettings(input);
  const plan = planData(settings.bytes, settings.level, input.version);
  const layout = new SymbolLayout(plan.version);
  const size = layout.size;
  const { strokeWidth } = settings;

  // Each stage draws from its own generator, so changing one stage's use of
  // randomness does not reshuffle the others.
  const rng = new Rng(settings.seed);
  const pictureRng = rng.fork();
  const fitRng = rng.fork();
  const conceptRng = rng.fork();

  const placed = await readText(input, size, strokeWidth);
  const inkStrokes = placeInk(input.ink, layout);
  const pictureAreas = placePictures(
    settings.pictures,
    settings.pictureCount,
    layout,
    [...placed.lineBoxes, ...inkBoxes(inkStrokes)],
    pictureRng,
  );

  const target = new Target(size);
  wishForText(target, placed.strokes, inkStrokes);
  const pictureMarks = pictureAreas.flat();
  wishForPictures(target, pictureMarks);
  const { matrix, mask } = fit(
    plan,
    layout,
    new BlockPlan(plan.version, settings.level),
    target,
    fitRng,
  );

  const words = resolveStrokes(placed.strokes, strokeWidth, matrix, settings.fit);

  const patterns: Shape[] = patternMarks(layout).map((mark) => toShape(mark, "module"));
  const pictures: Shape[] = pictureMarks.map((area) => toShape(area, "picture"));
  const text: Shape[] = words.strokes
    .filter((points) => points.length > 0)
    .map((points) => toShape({ type: "stroke", width: strokeWidth, points }, "text"));
  const ink = drawInk(inkStrokes, matrix, settings.fit);

  const index = new InkIndex(size);
  for (const shape of [...patterns, ...pictures, ...ink, ...text]) index.add(shape);
  const edges = fillEdges(ink, matrix, index);

  const gaps = cutGaps(matrix, index);

  const marks = settings.concept.draw({
    size,
    strokeWidth,
    dotWidth: DOT_WIDTH,
    rng: conceptRng,
    isDark: (x, y) => matrix.get(x, y),
    needsInk: (x, y) => matrix.get(x, y) && index.centre(x, y) !== "ink",
  });
  requireInside(marks, size, settings.concept);
  const drawing: Drawing = {
    size,
    modules: matrix.toBytes(),
    shapes: [
      ...patterns,
      ...marks.map((mark) => toShape(mark, "module")),
      ...pictures,
      ...edges,
      ...ink,
      ...text,
    ],
    gaps,
  };

  // Everything the engine drew is already consistent, so a mismatch here is the concept's.
  const [mismatch, ...others] = verify(drawing);
  if (mismatch) {
    throw new DrawQrError(
      "CONCEPT_INVALID",
      `concept "${settings.concept.name}" left module ${mismatch.x},${mismatch.y} ` +
        `${mismatch.expected === "dark" ? "without ink" : "with ink on a light centre"}` +
        (others.length > 0 ? ` (and ${others.length} more)` : ""),
    );
  }

  const warnings: Warning[] = [];
  if (placed.letterSize > 0 && placed.letterSize < MIN_LETTER_SIZE) warnings.push("TEXT_TOO_SMALL");
  if (inkDensity(placed) > DENSE_LIMIT) warnings.push("STROKES_TOO_DENSE");
  if (words.bentRatio > AUTO_KEEP_RATIO) warnings.push("TOO_MUCH_BENDING");

  return {
    drawing,
    report: {
      bytes: plan.bytes,
      maxBytes: plan.maxBytes,
      version: plan.version,
      level: plan.level,
      mask,
      seed: settings.seed,
      fit: words.mode,
      bentRatio: words.bentRatio,
      letterSize: placed.letterSize,
      pictures: pictureAreas.length,
      warnings,
    },
  };
}
