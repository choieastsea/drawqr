import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { type Concept, concepts, createQr, pictures, toSvg } from "drawqr";
import { fontStrokes } from "drawqr-strokes";
import { describe, expect, it } from "vitest";
import { conditions, type ScanResult, scan } from "../src/index.js";

function fixture(file: string): Uint8Array {
  return readFileSync(
    fileURLToPath(new URL(`../../strokes/test/fixtures/${file}`, import.meta.url)),
  );
}

/** Hangul packs more strokes into a letter than Latin does, so it leaves less room. */
const WORDS = {
  english: { text: "Hello\nworld", strokes: fontStrokes(fixture("IndieFlower-Regular.ttf")) },
  korean: {
    text: "안녕!\n만나서\n반가워",
    strokes: fontStrokes(fixture("NanumPenScript-Regular.ttf")),
  },
};
const DATA = "https://example.com";
const SEEDS = [1, 2, 3];

/** Black ink, and dark colours that leave less room for error once blurred. */
const INKS = {
  black: { text: "#17130a", picture: "#b01a16" },
  coloured: { text: "#0b5d3b", picture: "#b01a16", module: "#1b1b1b" },
};

async function scanAll(
  concept: Concept,
  fit: "bend" | "keep",
  ink: keyof typeof INKS,
  words: keyof typeof WORDS,
): Promise<ScanResult[]> {
  const results: ScanResult[] = [];
  for (const seed of SEEDS) {
    const { drawing } = await createQr({
      data: DATA,
      ...WORDS[words],
      concept,
      fit,
      seed,
      pictures: [pictures.heart],
    });
    results.push(...(await scan(toSvg(drawing, INKS[ink]))));
  }
  return results;
}

function rate(results: readonly ScanResult[], decoder: string, condition?: string): number {
  const relevant = results.filter(
    (r) => r.decoder === decoder && (condition === undefined || r.condition === condition),
  );
  return relevant.filter((r) => r.text === DATA).length / relevant.length;
}

describe.each([
  ["doodle", "bend", "black", "english", concepts.doodle],
  ["bars", "bend", "black", "english", concepts.bars],
  ["doodle", "keep", "black", "english", concepts.doodle],
  ["doodle", "bend", "coloured", "english", concepts.doodle],
  ["bars", "bend", "coloured", "english", concepts.bars],
  ["doodle", "bend", "black", "korean", concepts.doodle],
  ["bars", "bend", "coloured", "korean", concepts.bars],
] as const)("%s with fit %s in %s ink, %s words", (_name, fit, ink, words, concept) => {
  it("reads back from every clean and blurred render, and from most other rough ones", async () => {
    const results = await scanAll(concept, fit, ink, words);
    const summary = Object.keys(conditions).map(
      (c) =>
        `${c} zxing ${rate(results, "zxing", c).toFixed(2)} jsqr ${rate(results, "jsqr", c).toFixed(2)}`,
    );
    console.info(`${concept.name}/${fit}/${ink}/${words}: ${summary.join(" | ")}`);
    expect(results.every((r) => r.text === null || r.text === DATA)).toBe(true);
    expect(rate(results, "zxing", "original")).toBe(1);
    expect(rate(results, "jsqr", "original")).toBe(1);
    expect(rate(results, "zxing")).toBeGreaterThanOrEqual(0.9);
    expect(rate(results, "jsqr")).toBeGreaterThanOrEqual(0.8);
    // Lone dots are the first thing blur washes out. Both decoders read every blurred
    // symbol when the dots are large enough; see `DOT_WIDTH` in `createQr.ts`.
    expect(rate(results, "zxing", "blurred")).toBe(1);
    expect(rate(results, "jsqr", "blurred")).toBe(1);
  }, 60_000);
});
