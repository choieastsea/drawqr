import type { StrokeSource, TextLine } from "drawqr";
import * as hb from "harfbuzzjs";
import { outlineRings, type Point } from "./outline.js";
import { centreLines } from "./skeleton.js";

/** Options for {@link fontStrokes}. */
export interface FontStrokesOptions {
  /** Which face to use when the file is a collection (`.ttc`). Defaults to the first. */
  readonly faceIndex?: number;
}

/** Advance used for white space the font has no glyph for, in em. */
const FALLBACK_SPACE = 0.3;

/**
 * A stroke source backed by a font file. Text is shaped with HarfBuzz, so
 * scripts that need reordering or joining come out right, and each glyph is
 * reduced to the centre lines of its outline.
 *
 * Works the same in Node and in the browser; pass the bytes of a TrueType or
 * OpenType file. Text mixing left-to-right and right-to-left runs on one line
 * is not reordered.
 */
export function fontStrokes(
  data: ArrayBuffer | Uint8Array,
  options: FontStrokesOptions = {},
): StrokeSource {
  const face = new hb.Face(new hb.Blob(data), options.faceIndex ?? 0);
  const font = new hb.Font(face);
  const unitsPerEm = face.upem;
  const cache = new Map<number, Point[][]>();

  const strokesOf = (glyph: number): Point[][] => {
    let strokes = cache.get(glyph);
    if (!strokes) {
      strokes = centreLines(outlineRings(font.glyphToJson(glyph), unitsPerEm));
      cache.set(glyph, strokes);
    }
    return strokes;
  };

  const readLine = (line: string, missing: string[]): TextLine => {
    // HarfBuzz objects are released by the library when they are collected.
    const buffer = new hb.Buffer();
    buffer.addText(line);
    buffer.guessSegmentProperties();
    hb.shape(font, buffer);
    const glyphs = buffer.getGlyphInfosAndPositions();
    // A cluster is a run of characters shaped together; it starts at a UTF-16 offset into the line.
    const starts = [...new Set(glyphs.map((glyph) => glyph.cluster))].sort((a, b) => a - b);
    const reported = new Set<number>();
    const strokes: Point[][] = [];
    let penX = 0;
    let penY = 0;
    for (const glyph of glyphs) {
      const advance = (glyph.xAdvance ?? 0) / unitsPerEm;
      if (glyph.codepoint === 0) {
        // Glyph 0 is the font's "missing" box. Name the characters of the
        // cluster the font has no glyph for, not simply the first one.
        const end = starts[starts.indexOf(glyph.cluster) + 1] ?? line.length;
        const chars = [...line.slice(glyph.cluster, end)];
        const absent = chars.filter((char) => !font.nominalGlyph(char.codePointAt(0) ?? 0));
        const blank = chars.every((char) => /\s/u.test(char));
        if (blank) {
          penX += advance || FALLBACK_SPACE;
          continue;
        }
        if (!reported.has(glyph.cluster)) {
          reported.add(glyph.cluster);
          missing.push(...(absent.length > 0 ? absent : chars.slice(0, 1)));
        }
      } else {
        const dx = penX + (glyph.xOffset ?? 0) / unitsPerEm;
        const dy = penY - (glyph.yOffset ?? 0) / unitsPerEm;
        for (const stroke of strokesOf(glyph.codepoint)) {
          strokes.push(stroke.map(([x, y]): Point => [x + dx, y + dy]));
        }
      }
      penX += advance;
      penY -= (glyph.yAdvance ?? 0) / unitsPerEm;
    }
    return { strokes };
  };

  return {
    async read(text) {
      const missing: string[] = [];
      const lines = text.split(/\r\n|\r|\n/).map((line) => readLine(line, missing));
      return { lines, missing };
    },
  };
}
