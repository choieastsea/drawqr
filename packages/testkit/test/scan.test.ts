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

async function scanAll(concept: Concept, fit: "bend" | "keep"): Promise<ScanResult[]> {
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
    results.push(...(await scan(toSvg(drawing, { text: "#17130a", picture: "#b01a16" }))));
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
  ["doodle", concepts.doodle, "bend"],
  ["bars", concepts.bars, "bend"],
  ["doodle", concepts.doodle, "keep"],
] as const)("%s with fit %s", (_name, concept, fit) => {
  it("reads back from a clean render with every decoder, and from most rough ones", async () => {
    const results = await scanAll(concept, fit);
    const summary = Object.keys(conditions).map(
      (c) =>
        `${c} zxing ${rate(results, "zxing", c).toFixed(2)} jsqr ${rate(results, "jsqr", c).toFixed(2)}`,
    );
    console.info(`${concept.name}/${fit}: ${summary.join(" | ")}`);
    expect(results.every((r) => r.text === null || r.text === DATA)).toBe(true);
    expect(rate(results, "zxing", "original")).toBe(1);
    expect(rate(results, "jsqr", "original")).toBe(1);
    expect(rate(results, "zxing")).toBeGreaterThanOrEqual(0.9);
    expect(rate(results, "jsqr")).toBeGreaterThanOrEqual(0.8);
  }, 60_000);
});
