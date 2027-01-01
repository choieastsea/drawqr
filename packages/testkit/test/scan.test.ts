import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { type Concept, concepts, createQr, pictures, toSvg } from "drawqr";
import { fontStrokes } from "drawqr-strokes";
import { describe, expect, it } from "vitest";
import { conditions, type ScanResult, scan } from "../src/index.js";

const font = fontStrokes(
  readFileSync(
    fileURLToPath(new URL("../../strokes/test/fixtures/IndieFlower-Regular.ttf", import.meta.url)),
  ),
);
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
): Promise<ScanResult[]> {
  const results: ScanResult[] = [];
  for (const seed of SEEDS) {
    const { drawing } = await createQr({
      data: DATA,
      text: "Hello\nworld",
      strokes: font,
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
  ["doodle", "bend", "black", concepts.doodle],
  ["bars", "bend", "black", concepts.bars],
  ["doodle", "keep", "black", concepts.doodle],
  ["doodle", "bend", "coloured", concepts.doodle],
  ["bars", "bend", "coloured", concepts.bars],
] as const)("%s with fit %s in %s ink", (_name, fit, ink, concept) => {
  it("reads back from every clean and blurred render, and from most other rough ones", async () => {
    const results = await scanAll(concept, fit, ink);
    const summary = Object.keys(conditions).map(
      (c) =>
        `${c} zxing ${rate(results, "zxing", c).toFixed(2)} jsqr ${rate(results, "jsqr", c).toFixed(2)}`,
    );
    console.info(`${concept.name}/${fit}/${ink}: ${summary.join(" | ")}`);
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
