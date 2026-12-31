import { describe, expect, it } from "vitest";
import { fit } from "../../src/fit/fit.js";
import { Target } from "../../src/fit/target.js";
import { Rng } from "../../src/geom/rng.js";
import { BlockPlan } from "../../src/qr/blockPlan.js";
import { planData } from "../../src/qr/encode.js";
import { SymbolLayout } from "../../src/qr/symbolLayout.js";
import type { Level } from "../../src/qr/tables.js";
import { decodeMatrix } from "../support/decode.js";

const encoder = new TextEncoder();

function setup(text: string, level: Level = "L", version?: number) {
  const payload = encoder.encode(text);
  const plan = planData(payload, level, version);
  const layout = new SymbolLayout(plan.version);
  return { payload, plan, layout, blocks: new BlockPlan(plan.version, level) };
}

/** Asks for a dark disc on a light square in the middle of the symbol. */
function discTarget(size: number, radius: number): Target {
  const target = new Target(size);
  const mid = (size - 1) / 2;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const d = Math.hypot(x - mid, y - mid);
      if (d <= radius) target.want(x, y, true, 2);
      else if (d <= radius + 3) target.want(x, y, false, 1);
    }
  }
  return target;
}

/** Share of the wishes with exactly this weight that the cells grant. */
function agreement(target: Target, cells: Uint8Array, weight: number): number {
  let asked = 0;
  let granted = 0;
  for (let i = 0; i < cells.length; i++) {
    if (target.weightAt(i) !== weight) continue;
    asked++;
    if ((cells[i] === 1) === target.darkAt(i)) granted++;
  }
  return granted / asked;
}

describe("fit", () => {
  it("keeps the payload readable whatever the target asks for", () => {
    for (const level of ["L", "M"] as const) {
      for (const version of [2, 6, 7, 10, 15]) {
        const { payload, plan, layout, blocks } = setup("https://example.com/a", level, version);
        const target = discTarget(layout.size, layout.size / 4);
        const { matrix } = fit(plan, layout, blocks, target, new Rng(version));
        expect(decodeMatrix(matrix), `v${version}-${level}`).toEqual(payload);
      }
    }
  });

  it("grants nearly every wish when padding is plentiful", () => {
    const { plan, layout, blocks } = setup("https://example.com");
    const target = discTarget(layout.size, 7);
    const cells = fit(plan, layout, blocks, target, new Rng(1)).matrix.toBytes();
    expect(agreement(target, cells, 2)).toBeGreaterThan(0.97);
    expect(agreement(target, cells, 1)).toBeGreaterThan(0.9);
  });

  it("serves heavy wishes before light ones when padding runs short", () => {
    const { plan, layout, blocks } = setup("x".repeat(100));
    // Every module is wished for, in a random colour, so wishes far outnumber free bits.
    const target = new Target(layout.size);
    const rng = new Rng(11);
    for (let y = 0; y < layout.size; y++) {
      for (let x = 0; x < layout.size; x++) {
        target.want(x, y, rng.next() < 0.5, rng.next() < 0.5 ? 2 : 1);
      }
    }
    const cells = fit(plan, layout, blocks, target, new Rng(1)).matrix.toBytes();
    expect(agreement(target, cells, 2)).toBeGreaterThan(agreement(target, cells, 1) + 0.1);
  });

  it("still produces a valid symbol with no padding at all", () => {
    const { payload, plan, layout, blocks } = setup("y".repeat(134));
    const { matrix } = fit(plan, layout, blocks, discTarget(layout.size, 8), new Rng(1));
    expect(decodeMatrix(matrix)).toEqual(payload);
  });

  it("lets wishes on remainder modules steer the mask", () => {
    // Version 2 ends with seven remainder modules that no codeword reaches.
    const { plan, layout, blocks } = setup("hi", "L", 2);
    const cells = Array.from(layout.dataCells.slice(-7));
    for (const dark of [true, false]) {
      const target = new Target(layout.size);
      for (const cell of cells) {
        target.want(cell % layout.size, Math.floor(cell / layout.size), dark, 1);
      }
      const bytes = fit(plan, layout, blocks, target, new Rng(1)).matrix.toBytes();
      const granted = cells.filter((cell) => (bytes[cell] === 1) === dark).length;
      expect(granted).toBeGreaterThanOrEqual(5);
    }
  });

  it("keeps the first of two equal fractional wishes", () => {
    const target = new Target(3);
    target.want(1, 1, true, 0.1);
    target.want(1, 1, false, 0.1);
    expect(target.darkAt(4)).toBe(true);
  });

  it("is decided by the seed", () => {
    const run = (seed: number) => {
      const { plan, layout, blocks } = setup("https://example.com");
      return fit(plan, layout, blocks, discTarget(layout.size, 5), new Rng(seed)).matrix.toBytes();
    };
    expect(run(3)).toEqual(run(3));
    expect(run(3)).not.toEqual(run(4));
  });

  it("does not leave free modules in a regular pattern", () => {
    const { plan, layout, blocks } = setup("https://example.com");
    const cells = fit(plan, layout, blocks, new Target(layout.size), new Rng(5)).matrix.toBytes();
    const dark = cells.reduce((sum, cell) => sum + cell, 0) / cells.length;
    expect(dark).toBeGreaterThan(0.4);
    expect(dark).toBeLessThan(0.6);
  });
});
