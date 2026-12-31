import QRCode from "qrcode";
import { describe, expect, it } from "vitest";
import { DrawQrError } from "../../src/errors.js";
import { BlockPlan } from "../../src/qr/blockPlan.js";
import { planData } from "../../src/qr/encode.js";
import { buildMatrix } from "../../src/qr/matrix.js";
import { SymbolLayout } from "../../src/qr/symbolLayout.js";
import { alignmentCenters, byteCapacity, type Level, rawDataModules } from "../../src/qr/tables.js";
import { standardPadding } from "../support/standardPadding.js";

function ours(payload: Uint8Array, level: Level, version: number, mask: number): Uint8Array {
  const plan = planData(payload, level, version);
  const blocks = new BlockPlan(version, level);
  const stream = blocks.interleave(blocks.encodeBlocks(standardPadding(plan)));
  return buildMatrix(new SymbolLayout(version), level, stream, mask).toBytes();
}

function reference(payload: Uint8Array, level: Level, version: number, mask: number): Uint8Array {
  const qr = QRCode.create([{ data: payload, mode: "byte" }], {
    version,
    errorCorrectionLevel: level,
    maskPattern: mask as QRCode.QRCodeMaskPattern,
  });
  return Uint8Array.from(qr.modules.data);
}

function sampleBytes(length: number, seed: number): Uint8Array {
  const bytes = new Uint8Array(length);
  let state = seed + 1;
  for (let i = 0; i < length; i++) {
    state = (state * 1103515245 + 12345) & 0x7fffffff;
    bytes[i] = state >>> 16;
  }
  return bytes;
}

describe("qr encoding", () => {
  it("matches an independent encoder for every version, level and mask", () => {
    for (const level of ["L", "M"] as const) {
      for (let version = 1; version <= 40; version++) {
        const capacity = byteCapacity(version, level);
        const lengths = [0, 1, Math.floor(capacity / 2), capacity - 1, capacity];
        for (const [i, length] of lengths.entries()) {
          const payload = sampleBytes(length, version * 10 + i);
          const mask = (version + i) % 8;
          expect(ours(payload, level, version, mask), `v${version}-${level} len ${length}`).toEqual(
            reference(payload, level, version, mask),
          );
        }
      }
    }
  });

  it("covers every mask on one version", () => {
    const payload = sampleBytes(40, 99);
    for (let mask = 0; mask < 8; mask++) {
      expect(ours(payload, "L", 6, mask)).toEqual(reference(payload, "L", 6, mask));
    }
  });

  it("orders exactly the data modules", () => {
    for (const version of [1, 2, 6, 7, 14, 32, 40]) {
      expect(new SymbolLayout(version).dataCells.length).toBe(rawDataModules(version));
    }
  });

  it("places alignment patterns at the standard centres", () => {
    expect(alignmentCenters(1)).toEqual([]);
    expect(alignmentCenters(6)).toEqual([6, 34]);
    expect(alignmentCenters(7)).toEqual([6, 22, 38]);
    expect(alignmentCenters(32)).toEqual([6, 34, 60, 86, 112, 138]);
  });
});

describe("planData", () => {
  it("picks version 6 or larger by default", () => {
    expect(planData(new Uint8Array(10), "L").version).toBe(6);
    expect(planData(new Uint8Array(134), "L").version).toBe(6);
    expect(planData(new Uint8Array(135), "L").version).toBe(7);
  });

  it("leaves whole bytes after the terminator free", () => {
    const plan = planData(new Uint8Array(20), "L", 6);
    // 4 mode bits + 8 count bits + 160 payload bits + 4 terminator bits = 176 bits.
    expect(plan.freeFromBit).toBe(176);
    expect(plan.maxBytes).toBe(134);
  });

  it("has no free bits when the payload fills the symbol", () => {
    const plan = planData(new Uint8Array(134), "L", 6);
    expect(plan.freeFromBit).toBe(plan.codewords.length * 8);
  });

  it("rejects data that does not fit", () => {
    const tooLong = () => planData(new Uint8Array(135), "L", 6);
    expect(tooLong).toThrow(DrawQrError);
    expect(tooLong).toThrow(/135 bytes/);
    expect(() => planData(new Uint8Array(1), "L", 41)).toThrow(/version/);
  });
});
