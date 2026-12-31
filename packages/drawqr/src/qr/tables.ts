/** Constants and formulas from ISO/IEC 18004 for the levels the engine offers. */

export type Level = "L" | "M";

export const MIN_VERSION = 1;
export const MAX_VERSION = 40;

// Index 0 is unused so that the version number is the index.
const ECC_PER_BLOCK: Record<Level, readonly number[]> = {
  L: [
    0, 7, 10, 15, 20, 26, 18, 20, 24, 30, 18, 20, 24, 26, 30, 22, 24, 28, 30, 28, 28, 28, 28, 30,
    30, 26, 28, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30,
  ],
  M: [
    0, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24, 24, 28, 28, 26, 26, 26, 26, 28, 28,
    28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28,
  ],
};

const BLOCK_COUNT: Record<Level, readonly number[]> = {
  L: [
    0, 1, 1, 1, 1, 1, 2, 2, 2, 2, 4, 4, 4, 4, 4, 6, 6, 6, 6, 7, 8, 8, 9, 9, 10, 12, 12, 12, 13, 14,
    15, 16, 17, 18, 19, 19, 20, 21, 22, 24, 25,
  ],
  M: [
    0, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10, 10, 11, 13, 14, 16, 17, 17, 18, 20, 21, 23, 25,
    26, 28, 29, 31, 33, 35, 37, 38, 40, 43, 45, 47, 49,
  ],
};

/** The two format-information bits that identify a level. */
export const LEVEL_BITS: Record<Level, number> = { L: 1, M: 0 };

function lookup(table: readonly number[], version: number): number {
  const value = table[version];
  if (value === undefined || version < MIN_VERSION) {
    throw new RangeError(`QR version out of range: ${version}`);
  }
  return value;
}

export function symbolSize(version: number): number {
  return 17 + 4 * version;
}

/** Number of modules that carry codeword or remainder bits. */
export function rawDataModules(version: number): number {
  let result = (16 * version + 128) * version + 64;
  if (version >= 2) {
    const align = Math.floor(version / 7) + 2;
    result -= (25 * align - 10) * align - 55;
    if (version >= 7) result -= 36;
  }
  return result;
}

/** Centre coordinates used for alignment patterns, ascending. Empty for version 1. */
export function alignmentCenters(version: number): number[] {
  if (version === 1) return [];
  const count = Math.floor(version / 7) + 2;
  const step = version === 32 ? 26 : Math.ceil((version * 4 + 4) / (count * 2 - 2)) * 2;
  const centers = [6];
  for (let pos = symbolSize(version) - 7; centers.length < count; pos -= step) {
    centers.splice(1, 0, pos);
  }
  return centers;
}

export interface BlockShape {
  /** Number of Reed-Solomon blocks. */
  readonly blocks: number;
  /** Error-correction codewords in every block. */
  readonly eccLen: number;
  /** Data codewords in a short block; long blocks hold one more. */
  readonly shortDataLen: number;
  /** How many blocks are short. They come first. */
  readonly shortBlocks: number;
  /** Data codewords in the whole symbol. */
  readonly dataLen: number;
}

export function blockShape(version: number, level: Level): BlockShape {
  const blocks = lookup(BLOCK_COUNT[level], version);
  const eccLen = lookup(ECC_PER_BLOCK[level], version);
  const total = Math.floor(rawDataModules(version) / 8);
  const shortDataLen = Math.floor(total / blocks) - eccLen;
  return {
    blocks,
    eccLen,
    shortDataLen,
    shortBlocks: blocks - (total % blocks),
    dataLen: total - blocks * eccLen,
  };
}

/** Bits used by the byte-mode header: mode indicator plus character count. */
export function headerBits(version: number): number {
  return 4 + (version < 10 ? 8 : 16);
}

/** Largest payload, in bytes, that fits in byte mode. */
export function byteCapacity(version: number, level: Level): number {
  return Math.floor((blockShape(version, level).dataLen * 8 - headerBits(version)) / 8);
}
