import { describe, expect, it } from "vitest";
import {
  concepts,
  createQr,
  type Ink,
  type InkStroke,
  pictures,
  toSvg,
  verify,
} from "../../src/index.js";
import { BitMatrix } from "../../src/qr/bitMatrix.js";
import { blockFont } from "../support/blockFont.js";
import { decodeMatrix } from "../support/decode.js";

const DATA = "https://example.com";
const SHEET = 41;

/** A circle, closed, as a pen would draw it. */
function circle(cx: number, cy: number, r: number, width: number, group?: string): InkStroke {
  const points = Array.from({ length: 41 }, (_, i): [number, number] => {
    const turn = (i / 40) * Math.PI * 2;
    return [cx + r * Math.cos(turn), cy + r * Math.sin(turn)];
  });
  return group === undefined ? { points, width } : { points, width, group };
}
const sheet = (...strokes: InkStroke[]): Ink => ({ size: SHEET, strokes });
const face = sheet(
  circle(20, 20, 9, 1, "red"),
  { points: [[17, 18]], width: 1, group: "blue" },
  { points: [[23, 18]], width: 1, group: "blue" },
);

describe("ink", () => {
  it.each(
    [0.6, 1, 2].flatMap((width) =>
      (["bend", "keep", "auto"] as const).flatMap((fit) =>
        [6, 10].map((version) => ({ width, fit, version })),
      ),
    ),
  )("stays valid at width $width, fit $fit, version $version", async (options) => {
    const { width, ...rest } = options;
    for (const concept of [concepts.doodle, concepts.bars]) {
      for (let seed = 0; seed < 4; seed++) {
        const ink = sheet(circle(20, 20, 9, width), circle(30, 20, 5, width));
        const { drawing } = await createQr({ data: DATA, ink, concept, seed, ...rest });
        expect(verify(drawing)).toEqual([]);
        const bytes = decodeMatrix(new BitMatrix(drawing.size, drawing.modules));
        expect(new TextDecoder().decode(bytes)).toBe(DATA);
      }
    }
  });

  it("keeps a wide stroke where it was given", async () => {
    const stroke = circle(20, 20, 9, 1, "red");
    const { drawing } = await createQr({ data: DATA, ink: sheet(stroke), seed: 1, fit: "bend" });
    const [drawn] = drawing.shapes.filter(
      (s) => s.type === "stroke" && s.points.length > 1 && s.group,
    );
    expect(drawn).toMatchObject({ role: "text", group: "red", width: 1 });
    const points = drawn?.type === "stroke" ? drawn.points : [];
    expect(points).toHaveLength(stroke.points.length);
    for (const [i, [x, y]] of points.entries()) {
      expect(x).toBeCloseTo(stroke.points[i]?.[0] ?? Number.NaN, 1);
      expect(y).toBeCloseTo(stroke.points[i]?.[1] ?? Number.NaN, 1);
    }
  });

  it("scales the sheet to the symbol", async () => {
    const ink = sheet({ points: [[20.5, 20.5]], width: 1 });
    const { drawing } = await createQr({ data: DATA, ink, version: 10 });
    expect(drawing.shapes.at(-1)).toMatchObject({ points: [[28.5, 28.5]], width: 1.39 });
  });

  it("completes the modules at the edge of a stroke in the stroke's group", async () => {
    const { drawing } = await createQr({
      data: DATA,
      ink: sheet(circle(20, 20, 9, 1, "red")),
      seed: 1,
    });
    const dots = drawing.shapes.filter(
      (s) => s.type === "stroke" && s.width === 0.6 && s.role === "text",
    );
    expect(dots.length).toBeGreaterThan(0);
    expect(dots.every((dot) => dot.group === "red")).toBe(true);
  });

  it("goes together with text and keeps pictures off it", async () => {
    const ink = sheet(circle(20, 35, 3, 1, "red"));
    const { drawing, report } = await createQr({
      data: DATA,
      text: "HI",
      strokes: blockFont,
      ink,
      pictures: [pictures.heart],
      pictureCount: 4,
    });
    expect(verify(drawing)).toEqual([]);
    expect(report.letterSize).toBeGreaterThan(0);
    for (const shape of drawing.shapes) {
      if (shape.role !== "picture" || shape.type !== "area") continue;
      const centres = shape.rings.flat();
      expect(centres.some(([x, y]) => Math.hypot(x - 20, y - 35) < 3)).toBe(false);
    }
  });

  it("does not change a drawing when it is empty", async () => {
    const base = { data: DATA, text: "HI", strokes: blockFont, seed: 3 };
    const plain = await createQr(base);
    const empty = await createQr({ ...base, ink: sheet({ points: [], width: 1 }) });
    expect(toSvg(empty.drawing)).toBe(toSvg(plain.drawing));
  });

  it.each<[string, Ink]>([
    ["a sheet without a size", { size: 0, strokes: [] }],
    ["a line too thin to stay solid", sheet(circle(20, 20, 5, 0.2))],
    ["a line that leaves the symbol", sheet(circle(38, 20, 5, 1))],
    ["a coordinate that is not a number", sheet({ points: [[Number.NaN, 20]], width: 1 })],
    ["a width that is not a number", sheet({ points: [[20, 20]], width: Number.NaN })],
    [
      "a dot on the alignment pattern in the fourth corner",
      sheet({ points: [[34.5, 34.5]], width: 1 }),
    ],
    ["a dot on a finder pattern", sheet({ points: [[4, 4]], width: 1 })],
    [
      "a long line across a finder pattern",
      sheet({
        points: [
          [1, 9],
          [9, 1],
        ],
        width: 1,
      }),
    ],
  ])("refuses %s", async (_what, ink) => {
    await expect(createQr({ data: DATA, ink })).rejects.toMatchObject({ code: "INVALID_OPTION" });
  });

  it("may cover the alignment patterns further in, as text does", async () => {
    const ink = sheet(circle(20.5, 20.5, 2, 1));
    const { drawing } = await createQr({ data: DATA, ink, version: 10 });
    expect(verify(drawing)).toEqual([]);
  });

  it("gives each group its colour and the rest the text colour", async () => {
    const { drawing } = await createQr({ data: DATA, ink: face, seed: 1 });
    const svg = toSvg(drawing, { text: "#111111", groups: { red: "#a81a16" } });
    expect(svg).toContain('stroke="#a81a16"');
    expect(svg).toContain('stroke="#111111"');
    expect(svg).not.toContain("blue");
  });
});
