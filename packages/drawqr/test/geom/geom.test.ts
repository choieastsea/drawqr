import { describe, expect, it } from "vitest";
import { InkIndex, insideRings } from "../../src/geom/inkIndex.js";
import { distanceToSegment, pathLength, resample } from "../../src/geom/point.js";
import { hashBytes, Rng } from "../../src/geom/rng.js";
import { toShape } from "../../src/geom/shapes.js";

describe("Rng", () => {
  it("repeats for the same seed and differs for another", () => {
    const a = new Rng(7);
    const b = new Rng(7);
    const c = new Rng(8);
    const seqA = Array.from({ length: 5 }, () => a.next());
    expect(Array.from({ length: 5 }, () => b.next())).toEqual(seqA);
    expect(Array.from({ length: 5 }, () => c.next())).not.toEqual(seqA);
  });

  it("stays inside its bounds", () => {
    const rng = new Rng(1);
    for (let i = 0; i < 1000; i++) {
      const f = rng.next();
      expect(f).toBeGreaterThanOrEqual(0);
      expect(f).toBeLessThan(1);
      expect(rng.int(3)).toBeLessThan(3);
    }
  });

  it("hashes bytes stably", () => {
    expect(hashBytes(new TextEncoder().encode("a"))).toBe(0xe40c292c);
    expect(hashBytes(new Uint8Array())).toBe(0x811c9dc5);
  });
});

describe("point helpers", () => {
  it("measures distance to a segment, including past its ends", () => {
    expect(distanceToSegment([1, 1], [0, 0], [2, 0])).toBe(1);
    expect(distanceToSegment([3, 0], [0, 0], [2, 0])).toBe(1);
    expect(distanceToSegment([1, 1], [1, 0], [1, 0])).toBe(1);
  });

  it("resamples without losing vertices", () => {
    const pts = resample(
      [
        [0, 0],
        [1, 0],
        [1, 0.5],
      ],
      0.25,
    );
    expect(pts).toContainEqual([1, 0]);
    expect(pts.at(-1)).toEqual([1, 0.5]);
    expect(pts.length).toBe(7);
    expect(pathLength(pts)).toBeCloseTo(1.5);
  });

  it("refuses a step that would never advance", () => {
    expect(() => resample([[0, 0]], 0)).toThrow(RangeError);
  });
});

describe("InkIndex", () => {
  it("treats a stroke as a round-capped band", () => {
    const index = new InkIndex(4);
    index.add({
      type: "stroke",
      width: 0.6,
      points: [
        [0.5, 0.5],
        [2.5, 0.5],
      ],
    });
    expect(index.inked(1.5, 0.79)).toBe(true);
    expect(index.inked(1.5, 0.81)).toBe(false);
    expect(index.inked(2.79, 0.5)).toBe(true);
    expect(index.inked(2.81, 0.5)).toBe(false);
    expect(index.centre(1, 0)).toBe("ink");
    expect(index.centre(1, 1)).toBe("clear");
  });

  it("draws a single point as a dot", () => {
    const index = new InkIndex(2);
    index.add({ type: "stroke", width: 0.6, points: [[0.5, 0.5]] });
    expect(index.centre(0, 0)).toBe("ink");
    expect(index.centre(1, 0)).toBe("clear");
  });

  it("reports a centre on an ink edge as mixed", () => {
    const index = new InkIndex(2);
    index.add({
      type: "stroke",
      width: 0.6,
      points: [
        [0, 0.2],
        [2, 0.2],
      ],
    });
    expect(index.centre(0, 0)).toBe("mixed");
  });

  it("fills areas with the non-zero rule, so opposite rings make a hole", () => {
    const outer = [
      [0, 0],
      [4, 0],
      [4, 4],
      [0, 4],
    ] as const;
    const hole = [
      [1, 1],
      [1, 3],
      [3, 3],
      [3, 1],
    ] as const;
    expect(insideRings([outer, hole], 0.5, 0.5)).toBe(true);
    expect(insideRings([outer, hole], 2, 2)).toBe(false);
    expect(insideRings([outer, [...hole].reverse()], 2, 2)).toBe(true);
  });

  it("lets a gap remove ink", () => {
    const index = new InkIndex(3);
    index.add({
      type: "area",
      rings: [
        [
          [0, 0],
          [3, 0],
          [3, 3],
          [0, 3],
        ],
      ],
    });
    index.addGap({ x: 1.5, y: 1.5, radius: 0.3 });
    expect(index.centre(1, 1)).toBe("clear");
    expect(index.centre(0, 1)).toBe("ink");
    expect(index.inked(1.5, 1.85)).toBe(true);
  });

  it("applies a gap that reaches into neighbouring modules", () => {
    const index = new InkIndex(3);
    index.add({
      type: "stroke",
      width: 0.6,
      points: [
        [0.5, 1.5],
        [2.5, 1.5],
      ],
    });
    index.addGap({ x: 1.5, y: 1.5, radius: 1 });
    expect(index.inked(2.4, 1.5)).toBe(false);
    expect(index.inked(2.6, 1.5)).toBe(true);
  });
});

describe("toShape", () => {
  it("rounds to two decimals", () => {
    const shape = toShape({ type: "stroke", width: 0.6, points: [[1.23456, 2.999]] }, "text");
    expect(shape).toEqual({ type: "stroke", role: "text", width: 0.6, points: [[1.23, 3]] });
  });
});
