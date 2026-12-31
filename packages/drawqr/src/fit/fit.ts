import type { Rng } from "../geom/rng.js";
import type { BitMatrix } from "../qr/bitMatrix.js";
import type { Block, BlockPlan } from "../qr/blockPlan.js";
import type { DataPlan } from "../qr/encode.js";
import { MASK_COUNT, maskBit } from "../qr/mask.js";
import { buildMatrix } from "../qr/matrix.js";
import { eccFor } from "../qr/reedSolomon.js";
import type { SymbolLayout } from "../qr/symbolLayout.js";
import type { Target } from "./target.js";

export interface FitResult {
  readonly matrix: BitMatrix;
  readonly mask: number;
}

/** A module the target cares about, expressed as a bit of one block's codeword. */
interface Wish {
  /** Bit position inside the block, most significant bit of the first byte is 0. */
  readonly bit: number;
  readonly x: number;
  readonly y: number;
  readonly dark: boolean;
  readonly weight: number;
}

/** A basis vector reserved for one bit: adding it flips that bit and no earlier pivot. */
interface Pivot {
  readonly wish: Wish;
  readonly row: Uint32Array;
}

/**
 * The codewords of one block form an affine space over GF(2): a base codeword
 * plus any combination of one vector per free data bit. Reduction turns that
 * basis into pivots for the bits we care about most.
 */
interface BlockSpace {
  readonly base: Uint32Array;
  readonly pivots: readonly Pivot[];
  /** Basis vectors no wish claimed. They change only modules nobody asked about. */
  readonly spare: readonly Uint32Array[];
  readonly wishes: readonly Wish[];
  readonly bytes: number;
}

function words(bytes: number): number {
  return Math.ceil((bytes * 8) / 32);
}

function pack(bytes: Uint8Array): Uint32Array {
  const row = new Uint32Array(words(bytes.length));
  for (const [i, byte] of bytes.entries()) {
    for (let k = 0; k < 8; k++) {
      if ((byte >>> (7 - k)) & 1) {
        const bit = i * 8 + k;
        row[bit >>> 5] = (row[bit >>> 5] as number) | (1 << (bit & 31));
      }
    }
  }
  return row;
}

function unpack(row: Uint32Array, length: number): Uint8Array {
  const bytes = new Uint8Array(length);
  for (let bit = 0; bit < length * 8; bit++) {
    if (testBit(row, bit)) bytes[bit >>> 3] = (bytes[bit >>> 3] as number) | (0x80 >>> (bit & 7));
  }
  return bytes;
}

function testBit(row: Uint32Array, bit: number): boolean {
  return (((row[bit >>> 5] as number) >>> (bit & 31)) & 1) === 1;
}

function xorInto(row: Uint32Array, other: Uint32Array): void {
  for (let i = 0; i < row.length; i++) row[i] = (row[i] as number) ^ (other[i] as number);
}

/** One codeword per free data bit of the block: that bit set, plus the error correction it causes. */
function freeBasis(block: Block, freeFromBit: number): Uint32Array[] {
  const basis: Uint32Array[] = [];
  const firstFree = Math.max(0, freeFromBit - block.dataStart * 8);
  const unit = new Uint8Array(block.dataLen);
  const full = new Uint8Array(block.dataLen + block.eccLen);
  for (let bit = firstFree; bit < block.dataLen * 8; bit++) {
    unit[bit >>> 3] = 0x80 >>> (bit & 7);
    full.fill(0);
    full.set(unit);
    full.set(eccFor(unit, block.eccLen), block.dataLen);
    basis.push(pack(full));
    unit[bit >>> 3] = 0;
  }
  return basis;
}

function reduce(base: Uint8Array, basis: Uint32Array[], wishes: Wish[]): BlockSpace {
  // Heaviest first; the sort is stable, so equal weights keep stream order.
  const ordered = [...wishes].sort((a, b) => b.weight - a.weight);
  const pivots: Pivot[] = [];
  let pool = basis;
  for (const wish of ordered) {
    const index = pool.findIndex((row) => testBit(row, wish.bit));
    if (index < 0) continue; // The payload or the error correction decides this bit.
    const row = pool[index] as Uint32Array;
    pool = pool.filter((_, i) => i !== index);
    for (const other of pool) {
      if (testBit(other, wish.bit)) xorInto(other, row);
    }
    pivots.push({ wish, row });
  }
  return { base: pack(base), pivots, spare: pool, wishes: ordered, bytes: base.length };
}

/** The block's codeword that grants as many wishes as possible under `mask`, heaviest first. */
function settle(space: BlockSpace, mask: number): Uint32Array {
  const word = space.base.slice();
  for (const { wish, row } of space.pivots) {
    const wanted = wish.dark !== maskBit(mask, wish.x, wish.y);
    if (testBit(word, wish.bit) !== wanted) xorInto(word, row);
  }
  return word;
}

function score(space: BlockSpace, word: Uint32Array, mask: number): number {
  let total = 0;
  for (const wish of space.wishes) {
    const dark = testBit(word, wish.bit) !== maskBit(mask, wish.x, wish.y);
    if (dark === wish.dark) total += wish.weight;
  }
  return total;
}

/**
 * Chooses the padding bits and the mask so that the symbol agrees with
 * `target` as far as the code allows. Modules the target leaves free are
 * filled at random from `rng`, which keeps them from showing the mask pattern.
 */
export function fit(
  plan: DataPlan,
  layout: SymbolLayout,
  blocks: BlockPlan,
  target: Target,
  rng: Rng,
): FitResult {
  const size = layout.size;
  const streamBits = blocks.blockOf.length * 8;
  const wishes: Wish[][] = blocks.blocks.map(() => []);
  // Remainder modules hold a zero bit, so only the mask decides their colour.
  const remainder: Wish[] = [];
  for (const [i, cell] of layout.dataCells.entries()) {
    const weight = target.weightAt(cell);
    if (weight === 0) continue;
    const x = cell % size;
    const y = (cell - x) / size;
    const dark = target.darkAt(cell);
    if (i >= streamBits) {
      remainder.push({ bit: 0, x, y, dark, weight });
      continue;
    }
    const codeword = i >>> 3;
    wishes[blocks.blockOf[codeword] as number]?.push({
      bit: (blocks.offsetOf[codeword] as number) * 8 + (i & 7),
      x,
      y,
      dark,
      weight,
    });
  }

  const bases = blocks.encodeBlocks(plan.codewords);
  const spaces = blocks.blocks.map((block, b) =>
    reduce(bases[b] as Uint8Array, freeBasis(block, plan.freeFromBit), wishes[b] as Wish[]),
  );

  let best = { mask: 0, score: -1, codewords: [] as Uint32Array[] };
  for (let mask = 0; mask < MASK_COUNT; mask++) {
    const codewords = spaces.map((space) => settle(space, mask));
    let total = 0;
    for (const [b, space] of spaces.entries()) {
      total += score(space, codewords[b] as Uint32Array, mask);
    }
    for (const wish of remainder) {
      if (maskBit(mask, wish.x, wish.y) === wish.dark) total += wish.weight;
    }
    if (total > best.score) best = { mask, score: total, codewords };
  }

  const finished = spaces.map((space, b) => {
    const word = best.codewords[b] as Uint32Array;
    for (const row of space.spare) {
      if (rng.next() < 0.5) xorInto(word, row);
    }
    return unpack(word, space.bytes);
  });
  const matrix = buildMatrix(layout, plan.level, blocks.interleave(finished), best.mask);
  return { matrix, mask: best.mask };
}
