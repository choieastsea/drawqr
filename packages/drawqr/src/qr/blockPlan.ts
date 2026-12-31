import { eccFor } from "./reedSolomon.js";
import { blockShape, type Level } from "./tables.js";

/** One Reed-Solomon block: where its data sits in the data stream, and its lengths. */
export interface Block {
  /** Offset of the block's first byte in the sequential data codewords. */
  readonly dataStart: number;
  readonly dataLen: number;
  readonly eccLen: number;
}

/**
 * How data codewords are split into blocks and how block codewords are
 * interleaved into the stream that is written to the symbol.
 */
export class BlockPlan {
  readonly blocks: readonly Block[];
  /** Data codewords in the whole symbol. */
  readonly dataLen: number;
  /** For each codeword of the interleaved stream, the block it belongs to. */
  readonly blockOf: Uint16Array;
  /** For each codeword of the interleaved stream, its offset inside the block (data, then ecc). */
  readonly offsetOf: Uint16Array;

  constructor(version: number, level: Level) {
    const shape = blockShape(version, level);
    const blocks: Block[] = [];
    let dataStart = 0;
    for (let b = 0; b < shape.blocks; b++) {
      const dataLen = shape.shortDataLen + (b < shape.shortBlocks ? 0 : 1);
      blocks.push({ dataStart, dataLen, eccLen: shape.eccLen });
      dataStart += dataLen;
    }
    this.blocks = blocks;
    this.dataLen = shape.dataLen;

    const blockOf: number[] = [];
    const offsetOf: number[] = [];
    for (let i = 0; i <= shape.shortDataLen; i++) {
      for (const [b, block] of blocks.entries()) {
        if (i < block.dataLen) {
          blockOf.push(b);
          offsetOf.push(i);
        }
      }
    }
    for (let i = 0; i < shape.eccLen; i++) {
      for (const [b, block] of blocks.entries()) {
        blockOf.push(b);
        offsetOf.push(block.dataLen + i);
      }
    }
    this.blockOf = Uint16Array.from(blockOf);
    this.offsetOf = Uint16Array.from(offsetOf);
  }

  /** Splits sequential data codewords into blocks and appends error correction to each. */
  encodeBlocks(data: Uint8Array): Uint8Array[] {
    if (data.length !== this.dataLen) throw new RangeError("wrong number of data codewords");
    return this.blocks.map((block) => {
      const full = new Uint8Array(block.dataLen + block.eccLen);
      const part = data.subarray(block.dataStart, block.dataStart + block.dataLen);
      full.set(part);
      full.set(eccFor(part, block.eccLen), block.dataLen);
      return full;
    });
  }

  /** Interleaves complete block codewords into the stream written to the symbol. */
  interleave(blockCodewords: readonly Uint8Array[]): Uint8Array {
    const stream = new Uint8Array(this.blockOf.length);
    for (let i = 0; i < stream.length; i++) {
      const block = blockCodewords[this.blockOf[i] as number];
      if (!block) throw new RangeError("missing block");
      stream[i] = block[this.offsetOf[i] as number] as number;
    }
    return stream;
  }
}
