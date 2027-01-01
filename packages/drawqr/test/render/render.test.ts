import { describe, expect, it } from "vitest";
import type { Drawing } from "../../src/drawing.js";
import { DrawQrError } from "../../src/errors.js";
import { checkColors } from "../../src/render/color.js";
import { toSvg } from "../../src/render/svg.js";

const tiny: Drawing = {
  size: 3,
  modules: Uint8Array.from([1, 1, 0, 0, 1, 0, 0, 0, 1]),
  gaps: [],
  shapes: [
    {
      type: "stroke",
      role: "module",
      width: 0.6,
      points: [
        [0.5, 0.5],
        [1.5, 0.5],
      ],
    },
    { type: "stroke", role: "module", width: 0.6, points: [[2.5, 2.5]] },
    { type: "stroke", role: "text", width: 0.5, points: [[1.5, 1.5]] },
    {
      type: "area",
      role: "picture",
      rings: [
        [
          [1, 1],
          [2, 1],
          [2, 2],
        ],
      ],
    },
  ],
};

describe("toSvg", () => {
  it("writes a quiet zone, a background and one path per role and width", () => {
    expect(toSvg(tiny, { text: "#123", picture: "#aabbcc" })).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 11 11">' +
        '<rect width="11" height="11" fill="#ffffff"/>' +
        '<g transform="translate(4 4)" stroke-linecap="round" stroke-linejoin="round">' +
        '<path fill="none" stroke="#000000" stroke-width="0.6" d="M0.5 0.5L1.5 0.5M2.5 2.5h0"/>' +
        '<path fill="#aabbcc" d="M1 1L2 1L2 2Z"/>' +
        '<path fill="none" stroke="#123" stroke-width="0.5" d="M1.5 1.5h0"/>' +
        "</g></svg>",
    );
  });

  it("paints groups in their own colour and in the order they were given", () => {
    const dot = (x: number, group?: string) => ({
      type: "stroke" as const,
      role: "text" as const,
      width: 1,
      points: [[x, 1] as const],
      ...(group === undefined ? {} : { group }),
    });
    const svg = toSvg(
      { ...tiny, shapes: [dot(0, "a"), dot(1, "a"), dot(2, "b"), dot(3, "a"), dot(4)] },
      { text: "#123", groups: { a: "#a00", b: "#00b" } },
    );
    const strokes = [...svg.matchAll(/stroke="(#[^"]+)" stroke-width="1" d="([^"]+)"/g)];
    expect(strokes.map(([, colour, d]) => [colour, d])).toEqual([
      ["#a00", "M0 1h0M1 1h0"],
      ["#00b", "M2 1h0"],
      ["#a00", "M3 1h0"],
      ["#123", "M4 1h0"],
    ]);
  });

  it("never writes a group name into the markup", () => {
    const shapes = tiny.shapes.map((shape) => ({ ...shape, group: '"><script>' }));
    expect(toSvg({ ...tiny, shapes })).not.toContain("script");
    expect(() => toSvg(tiny, { groups: { a: '#fff"/><script>' } })).toThrow(DrawQrError);
  });

  it("leaves out the background when asked", () => {
    expect(toSvg(tiny, { background: "none" })).not.toContain("<rect");
  });

  it("cuts gaps with a mask whose id follows the content", () => {
    const gapped = { ...tiny, gaps: [{ x: 1.5, y: 1.5, radius: 0.3 }] };
    const svg = toSvg(gapped);
    const id = /<mask id="(drawqr-[0-9a-z]+)"/.exec(svg)?.[1];
    expect(id).toBeDefined();
    expect(svg).toContain(`mask="url(#${id})"`);
    expect(svg).toContain('<circle cx="1.5" cy="1.5" r="0.3"/>');
    expect(toSvg(gapped)).toBe(svg);
    const moved = toSvg({ ...tiny, gaps: [{ x: 0.5, y: 1.5, radius: 0.3 }] });
    expect(/<mask id="([^"]+)"/.exec(moved)?.[1]).not.toBe(id);
  });

  it("refuses anything that is not a hex colour", () => {
    for (const bad of ["red", '#fff"/><script>', "#ffff", "rgb(0,0,0)", "none", ""]) {
      expect(() => toSvg(tiny, { text: bad }), bad).toThrow(DrawQrError);
    }
    expect(() => toSvg(tiny, { background: "url(#x)" })).toThrow(DrawQrError);
  });
});

describe("checkColors", () => {
  it("measures contrast against the background", () => {
    expect(checkColors().lowest).toBeCloseTo(21);
    const check = checkColors({ text: "#777777", module: "#000" });
    expect(check.text).toBeCloseTo(4.48, 1);
    expect(check.module).toBeCloseTo(21);
    expect(check.lowest).toBe(check.text);
    expect(check.darkOnLight).toBe(true);
  });

  it("counts the colours of groups", () => {
    const check = checkColors({ groups: { pen: "#777777" } });
    expect(check.text).toBeCloseTo(21);
    expect(check.lowest).toBeCloseTo(4.48, 1);
  });

  it("notices light ink on a dark background", () => {
    const check = checkColors({
      text: "#fff",
      picture: "#fff",
      module: "#fff",
      background: "#000",
    });
    expect(check.lowest).toBeCloseTo(21);
    expect(check.darkOnLight).toBe(false);
  });

  it("treats a transparent background as white", () => {
    expect(checkColors({ background: "none" }).lowest).toBeCloseTo(21);
  });
});
