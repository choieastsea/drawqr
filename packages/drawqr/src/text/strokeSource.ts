import type { Point } from "../geom/point.js";

/**
 * One line of text as strokes, in em units. The baseline is `y = 0`, `y`
 * grows downward, and the line starts at `x = 0`. Shaping and reading
 * direction are already applied: the points are where the ink goes.
 */
export interface TextLine {
  readonly strokes: readonly (readonly Point[])[];
}

export interface TextStrokes {
  /** One entry per line of the text, top to bottom. */
  readonly lines: readonly TextLine[];
  /** Characters the source has no strokes for. The engine refuses to draw if any are listed. */
  readonly missing: readonly string[];
}

/**
 * Turns text into strokes. Implement this to support a font pipeline, a
 * stroke dataset or pen input; the engine itself knows nothing about fonts
 * or languages.
 */
export interface StrokeSource {
  /** `text` may contain `\n`; return one `TextLine` per line. */
  read(text: string): Promise<TextStrokes>;
}
