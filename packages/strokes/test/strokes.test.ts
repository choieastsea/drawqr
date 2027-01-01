import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { concepts, createQr, verify } from "drawqr";
import { describe, expect, it } from "vitest";
import { fontStrokes } from "../src/index.js";
import { outlineRings, type Point } from "../src/outline.js";
import { centreLines } from "../src/skeleton.js";

const font = readFileSync(
  fileURLToPath(new URL("./fixtures/IndieFlower-Regular.ttf", import.meta.url)),
);

function rect(x0: number, y0: number, x1: number, y1: number): Point[] {
  return [
    [x0, y0],
    [x1, y0],
    [x1, y1],
    [x0, y1],
  ];
}

function length(stroke: readonly Point[]): number {
  let total = 0;
  for (let i = 1; i < stroke.length; i++) {
    total += Math.hypot(stroke[i]![0] - stroke[i - 1]![0], stroke[i]![1] - stroke[i - 1]![1]);
  }
  return total;
}

describe("outlineRings", () => {
  it("scales to em units and flips the y axis", () => {
    const rings = outlineRings(
      [
        { type: "M", values: [0, 0] },
        { type: "L", values: [1000, 0] },
        { type: "L", values: [1000, 500] },
        { type: "Z", values: [] },
      ],
      1000,
    );
    expect(rings).toEqual([
      [
        [0, -0],
        [1, -0],
        [1, -0.5],
      ],
    ]);
  });

  it("flattens curves onto the curve", () => {
    const [quad] = outlineRings(
      [
        { type: "M", values: [0, 0] },
        { type: "Q", values: [500, 1000, 1000, 0] },
        { type: "Z", values: [] },
      ],
      1000,
    );
    expect(Math.min(...quad!.map((p) => p[1]))).toBeCloseTo(-0.5, 2);
    const [cubic] = outlineRings(
      [
        { type: "M", values: [0, 0] },
        { type: "C", values: [0, 1000, 1000, 1000, 1000, 0] },
        { type: "Z", values: [] },
      ],
      1000,
    );
    expect(Math.min(...cubic!.map((p) => p[1]))).toBeCloseTo(-0.75, 2);
  });
});

describe("centreLines", () => {
  it("reduces a bar to one line along its middle", () => {
    const lines = centreLines([rect(0, 0, 1, 0.1)]);
    expect(lines).toHaveLength(1);
    const line = lines[0]!;
    for (const [, y] of line) expect(y).toBeCloseTo(0.05, 1);
    expect(length(line)).toBeGreaterThan(0.85);
    expect(length(line)).toBeLessThan(1);
  });

  it("reduces a ring to one closed loop", () => {
    const circle = (r: number, reverse: boolean): Point[] => {
      const points = Array.from({ length: 48 }, (_, i): Point => {
        const a = (i / 48) * Math.PI * 2;
        return [0.5 + Math.cos(a) * r, 0.5 + Math.sin(a) * r];
      });
      return reverse ? points.reverse() : points;
    };
    const lines = centreLines([circle(0.4, false), circle(0.3, true)]);
    expect(lines).toHaveLength(1);
    const loop = lines[0]!;
    expect(loop[0]).toEqual(loop.at(-1));
    for (const [x, y] of loop) expect(Math.hypot(x - 0.5, y - 0.5)).toBeCloseTo(0.35, 1);
    expect(length(loop)).toBeCloseTo(2 * Math.PI * 0.35, 0);
  });

  it("keeps the arms of a cross and drops thinning spurs", () => {
    const lines = centreLines([rect(0.45, 0, 0.55, 1), rect(0, 0.45, 1, 0.55)]);
    const long = lines.filter((line) => length(line) > 0.3);
    expect(long).toHaveLength(4);
    expect(lines).toHaveLength(4);
    const reach = { x0: 1, x1: 0, y0: 1, y1: 0 };
    for (const [x, y] of lines.flat()) {
      reach.x0 = Math.min(reach.x0, x);
      reach.x1 = Math.max(reach.x1, x);
      reach.y0 = Math.min(reach.y0, y);
      reach.y1 = Math.max(reach.y1, y);
    }
    expect(reach.x0).toBeLessThan(0.1);
    expect(reach.x1).toBeGreaterThan(0.9);
    expect(reach.y0).toBeLessThan(0.1);
    expect(reach.y1).toBeGreaterThan(0.9);
  });

  it("keeps a small blob as a mark of its own", () => {
    const lines = centreLines([rect(0, 0, 0.05, 0.05)]);
    expect(lines).toHaveLength(1);
  });

  it("returns nothing for an empty outline", () => {
    expect(centreLines([])).toEqual([]);
  });
});

describe("fontStrokes", () => {
  const source = fontStrokes(font);

  it("returns one line of strokes per line of text, in em units on the baseline", async () => {
    const { lines, missing } = await source.read("Hi\nyo");
    expect(missing).toEqual([]);
    expect(lines).toHaveLength(2);
    for (const line of lines) {
      expect(line.strokes.length).toBeGreaterThan(1);
      for (const [x, y] of line.strokes.flat()) {
        expect(x).toBeGreaterThan(-0.2);
        expect(x).toBeLessThan(2);
        expect(y).toBeGreaterThan(-1.2);
        expect(y).toBeLessThan(0.6);
      }
    }
    // Capital H stands on the baseline; y descends below it.
    const ys = (i: number) => lines[i]!.strokes.flat().map((p) => p[1]);
    expect(Math.max(...ys(0))).toBeLessThan(0.1);
    expect(Math.max(...ys(1))).toBeGreaterThan(0.1);
  });

  it("advances the pen, so later letters sit further right", async () => {
    const { lines } = await source.read("ll");
    const xs = lines[0]!.strokes.map((stroke) => stroke[0]![0]).sort((a, b) => a - b);
    expect(xs.at(-1)! - xs[0]!).toBeGreaterThan(0.15);
  });

  it("draws the dot of an i as its own stroke", async () => {
    const dotless = (await source.read("l")).lines[0]!.strokes.length;
    const dotted = (await source.read("i")).lines[0]!.strokes.length;
    expect(dotted).toBeGreaterThan(dotless);
  });

  it("lists characters the font lacks and lets spaces through", async () => {
    const { lines, missing } = await source.read("a 한 b 글");
    expect(missing).toEqual(["한", "글"]);
    expect(lines[0]!.strokes.length).toBeGreaterThan(0);
    expect((await source.read("  ")).lines[0]!.strokes).toEqual([]);
  });

  it("names the missing character of a cluster, not the one it is attached to", async () => {
    // A Hebrew point joins the cluster of the letter before it.
    expect((await source.read("a\u05b0")).missing).toEqual(["\u05b0"]);
    expect((await source.read("🎉🎉")).missing).toEqual(["🎉", "🎉"]);
  });

  it("leaves room for white space the font has no glyph for", async () => {
    const right = async (text: string) =>
      Math.max(...(await source.read(text)).lines[0]!.strokes.flat().map((p) => p[0]));
    const { missing } = await source.read("l\tl");
    expect(missing).toEqual([]);
    expect((await right("l\tl")) - (await right("ll"))).toBeGreaterThan(0.2);
  });

  it("accepts an ArrayBuffer and a face index", async () => {
    const buffer = font.buffer.slice(font.byteOffset, font.byteOffset + font.byteLength);
    const same = fontStrokes(buffer, { faceIndex: 0 });
    expect(await same.read("drawqr")).toEqual(await source.read("drawqr"));
  });

  it("gives the same strokes every time", async () => {
    expect(await fontStrokes(font).read("drawqr")).toEqual(await source.read("drawqr"));
  });

  it("feeds createQr a drawing that passes the centre check", async () => {
    for (const concept of [concepts.doodle, concepts.bars]) {
      const { drawing, report } = await createQr({
        data: "https://example.com",
        text: "Hello\nworld",
        strokes: source,
        concept,
        seed: 3,
      });
      expect(verify(drawing)).toEqual([]);
      expect(report.letterSize).toBeGreaterThan(7);
      expect(drawing.shapes.some((shape) => shape.role === "text")).toBe(true);
    }
  });

  it("reads Hangul from a Korean font", async () => {
    const korean = fontStrokes(
      readFileSync(
        fileURLToPath(new URL("./fixtures/NanumPenScript-Regular.ttf", import.meta.url)),
      ),
    );
    const { lines, missing } = await korean.read("안녕!\n반가워");
    expect(missing).toEqual([]);
    expect(lines).toHaveLength(2);
    // Three syllables need more strokes than two and a mark.
    expect(lines[1]!.strokes.length).toBeGreaterThan(3);
    const { drawing } = await createQr({
      data: "https://example.com",
      text: "안녕!\n반가워",
      strokes: korean,
      seed: 3,
    });
    expect(verify(drawing)).toEqual([]);
  });

  it("stops createQr when a character is missing", async () => {
    const attempt = createQr({ data: "x", text: "안녕", strokes: source });
    await expect(attempt).rejects.toMatchObject({ code: "MISSING_GLYPH", missing: ["안", "녕"] });
  });
});
