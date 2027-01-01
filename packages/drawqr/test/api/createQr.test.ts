import { describe, expect, it } from "vitest";
import {
  type Concept,
  concepts,
  createQr,
  DrawQrError,
  type Mark,
  payload,
  pictures,
  type QrInput,
  toSvg,
  verify,
} from "../../src/index.js";
import { BitMatrix } from "../../src/qr/bitMatrix.js";
import { blockFont } from "../support/blockFont.js";
import { decodeMatrix } from "../support/decode.js";

const base: QrInput = {
  data: payload.url("https://example.com"),
  text: "HELLO\nWORLD",
  strokes: blockFont,
};

function decode(modules: Uint8Array, size: number): string {
  const bytes = decodeMatrix(new BitMatrix(size, modules));
  return bytes ? new TextDecoder().decode(bytes) : "";
}

async function code(run: () => Promise<unknown>): Promise<string> {
  try {
    await run();
  } catch (error) {
    if (error instanceof DrawQrError) return error.code;
    throw error;
  }
  return "no error";
}

describe("createQr", () => {
  it("returns a drawing that matches its matrix and encodes the data", async () => {
    for (const concept of [concepts.doodle, concepts.bars]) {
      for (const fit of ["bend", "keep", "auto"] as const) {
        for (let seed = 0; seed < 8; seed++) {
          const { drawing } = await createQr({
            ...base,
            concept,
            fit,
            seed,
            pictures: [pictures.heart, pictures.star],
          });
          const label = `${concept.name} ${fit} seed ${seed}`;
          expect(verify(drawing), label).toEqual([]);
          expect(decode(drawing.modules, drawing.size), label).toBe("https://example.com");
        }
      }
    }
  });

  it("works without text or pictures", async () => {
    const { drawing, report } = await createQr({ data: "plain" });
    expect(verify(drawing)).toEqual([]);
    expect(decode(drawing.modules, drawing.size)).toBe("plain");
    expect(report).toMatchObject({ letterSize: 0, bentRatio: 0, pictures: 0, warnings: [] });
    expect(drawing.shapes.every((shape) => shape.role === "module")).toBe(true);
  });

  it("encodes bytes as they are", async () => {
    const data = Uint8Array.from([0, 255, 17, 34]);
    const { drawing, report } = await createQr({ ...base, data });
    expect(decodeMatrix(new BitMatrix(drawing.size, drawing.modules))).toEqual(data);
    expect(report.bytes).toBe(4);
  });

  it.each(
    [0.4, 0.5, 0.6].flatMap((strokeWidth) =>
      (["L", "M"] as const).flatMap((level) =>
        [3, 6, 9].map((version) => ({ strokeWidth, level, version })),
      ),
    ),
  )("stays valid at width $strokeWidth, level $level, version $version", async (options) => {
    const { drawing, report } = await createQr({ ...base, ...options });
    expect(verify(drawing)).toEqual([]);
    expect(decode(drawing.modules, drawing.size)).toBe("https://example.com");
    expect(report).toMatchObject({ version: options.version, level: options.level });
  });

  it("makes most modules under the text agree, so little has to bend", async () => {
    const { report } = await createQr({ ...base, fit: "bend" });
    expect(report.bentRatio).toBeLessThan(0.05);
    expect(report.fit).toBe("bend");
  });

  it("switches to keep when padding is too scarce to steer the modules", async () => {
    const long = { ...base, data: "x".repeat(130), version: 6 };
    const auto = await createQr(long);
    expect(auto.report.fit).toBe("keep");
    expect(auto.report.warnings).toContain("TOO_MUCH_BENDING");
    expect(auto.drawing.gaps.length).toBeGreaterThan(0);
    const forced = await createQr({ ...long, fit: "bend" });
    expect(forced.report.fit).toBe("bend");
    expect(forced.report.bentRatio).toBe(auto.report.bentRatio);
    expect(verify(forced.drawing)).toEqual([]);
  });

  it("grows the symbol for long data instead of failing", async () => {
    const { report } = await createQr({ data: "y".repeat(220) });
    expect(report.version).toBeGreaterThan(6);
    expect(report.maxBytes).toBeGreaterThanOrEqual(220);
  });

  it("is reproducible from the reported seed", async () => {
    const first = await createQr(base);
    const again = await createQr({ ...base, seed: first.report.seed });
    expect(toSvg(again.drawing)).toBe(toSvg(first.drawing));
    const other = await createQr({ ...base, seed: first.report.seed + 1 });
    expect(toSvg(other.drawing)).not.toBe(toSvg(first.drawing));
  });

  it("places pictures beside the text and counts them", async () => {
    const { drawing, report } = await createQr({
      ...base,
      pictures: [pictures.heart],
      pictureCount: 3,
    });
    expect(report.pictures).toBeGreaterThan(0);
    expect(drawing.shapes.filter((shape) => shape.role === "picture")).toHaveLength(
      report.pictures,
    );
  });

  it("warns about small and dense text without failing", async () => {
    const { report } = await createQr({ ...base, text: "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789" });
    expect(report.warnings).toContain("TEXT_TOO_SMALL");
    expect(report.letterSize).toBeLessThan(7);
  });

  it("names the characters it cannot draw", async () => {
    const attempt = createQr({ ...base, text: "WHO? ME?" });
    await expect(attempt).rejects.toMatchObject({ code: "MISSING_GLYPH", missing: ["?"] });
  });

  it.each<Partial<QrInput>>([
    { strokeWidth: 0.2 },
    { strokeWidth: 0.9 },
    { level: "H" as "L" },
    { fit: "snap" as "bend" },
    { pictureCount: -1 },
    { seed: Number.NaN },
    { version: 0 },
    { data: 5 as unknown as string },
    { pictures: [{ name: "bad", paths: ['M0 0"><script>'] }] },
  ])("rejects the option %j", async (options) => {
    expect(await code(() => createQr({ ...base, ...options }))).toBe("INVALID_OPTION");
  });

  it("asks for a stroke source when there is text", async () => {
    expect(await code(() => createQr({ data: "a", text: "no source" }))).toBe("INVALID_OPTION");
  });

  it("says so when the data does not fit the chosen version", async () => {
    expect(await code(() => createQr({ ...base, data: "z".repeat(200), version: 6 }))).toBe(
      "DATA_TOO_LONG",
    );
  });

  it("refuses a concept that leaves a dark module without ink", async () => {
    const lazy: Concept = { name: "lazy", draw: () => [] };
    await expect(createQr({ ...base, concept: lazy })).rejects.toThrow(
      /"lazy" left module .* without ink/,
    );
  });

  it("refuses a concept that inks light modules", async () => {
    const flood: Concept = {
      name: "flood",
      draw: ({ size }) => [
        {
          type: "area",
          rings: [
            [
              [0, 0],
              [size, 0],
              [size, size],
              [0, size],
            ],
          ],
        },
      ],
    };
    await expect(createQr({ ...base, concept: flood })).rejects.toMatchObject({
      code: "CONCEPT_INVALID",
    });
  });

  it.each([
    ["outside the symbol", -2],
    ["at a coordinate that is not a number", Number.NaN],
  ])("refuses a concept that draws %s", async (_where, x) => {
    const spill: Concept = {
      name: "spill",
      draw: (context) => [
        ...concepts.bars.draw(context),
        { type: "stroke", width: 0.6, points: [[x, 5]] },
      ],
    };
    await expect(createQr({ ...base, concept: spill })).rejects.toThrow(/outside the symbol/);
  });

  it("renders to markup made only of elements the engine wrote", async () => {
    const { drawing } = await createQr({ ...base, fit: "keep", pictures: [pictures.heart] });
    const svg = toSvg(drawing, { text: "#17130a", module: "#b01a16" });
    const stripped = svg.replace(/<\/?(?:svg|rect|defs|mask|g|circle|path)\b[^<>]*>/g, "");
    expect(stripped).toBe("");
    expect(svg).not.toMatch(/e[+-]\d|NaN|Infinity|undefined/);
  });

  it("accepts the concept shown in the README", async () => {
    const dots: Concept = {
      name: "dots",
      draw({ size, strokeWidth, needsInk }) {
        const marks: Mark[] = [];
        for (let y = 0; y < size; y++) {
          for (let x = 0; x < size; x++) {
            if (needsInk(x, y)) {
              marks.push({ type: "stroke", width: strokeWidth, points: [[x + 0.5, y + 0.5]] });
            }
          }
        }
        return marks;
      },
    };
    const { drawing } = await createQr({ ...base, concept: dots });
    expect(verify(drawing)).toEqual([]);
  });

  it("hands the concept only modules nothing else covers", async () => {
    let asked = 0;
    let dark = 0;
    const counting: Concept = {
      name: "counting",
      draw(context) {
        for (let y = 0; y < context.size; y++) {
          for (let x = 0; x < context.size; x++) {
            if (context.isDark(x, y)) dark++;
            if (context.needsInk(x, y)) asked++;
          }
        }
        expect(context.needsInk(3, 3)).toBe(false);
        expect(context.needsInk(-1, 0)).toBe(false);
        return concepts.bars.draw(context);
      },
    };
    await createQr({ ...base, concept: counting });
    expect(asked).toBeGreaterThan(0);
    expect(asked).toBeLessThan(dark - 3 * 33);
  });
});
