import { DrawQrError } from "../errors.js";
import {
  blockShape,
  byteCapacity,
  headerBits,
  type Level,
  MAX_VERSION,
  MIN_VERSION,
} from "./tables.js";

/**
 * Smallest version chosen automatically. Below it there are too few padding
 * bits for text to steer the modules.
 */
export const DEFAULT_MIN_VERSION = 6;

/** Data codewords with the payload written and the padding left open. */
export interface DataPlan {
  readonly version: number;
  readonly level: Level;
  /** All data codewords. Bits from `freeFromBit` on are zero and may take any value. */
  readonly codewords: Uint8Array;
  /** First bit after the payload, its terminator and byte alignment. */
  readonly freeFromBit: number;
  /** Payload size. */
  readonly bytes: number;
  /** Largest payload the version and level can hold. */
  readonly maxBytes: number;
}

function chooseVersion(length: number, level: Level, requested: number | undefined): number {
  if (requested !== undefined) {
    if (!Number.isInteger(requested) || requested < MIN_VERSION || requested > MAX_VERSION) {
      throw new DrawQrError("INVALID_OPTION", `version must be an integer from 1 to 40`);
    }
    if (length > byteCapacity(requested, level)) {
      throw new DrawQrError(
        "DATA_TOO_LONG",
        `${length} bytes do not fit version ${requested}-${level}, which holds ${byteCapacity(requested, level)}`,
      );
    }
    return requested;
  }
  for (let version = DEFAULT_MIN_VERSION; version <= MAX_VERSION; version++) {
    if (length <= byteCapacity(version, level)) return version;
  }
  throw new DrawQrError(
    "DATA_TOO_LONG",
    `${length} bytes exceed the largest symbol, which holds ${byteCapacity(MAX_VERSION, level)}`,
  );
}

/** Encodes `payload` in byte mode and reports where the free padding starts. */
export function planData(payload: Uint8Array, level: Level, version?: number): DataPlan {
  const chosen = chooseVersion(payload.length, level, version);
  const dataLen = blockShape(chosen, level).dataLen;
  const codewords = new Uint8Array(dataLen);

  let bit = 0;
  const put = (value: number, width: number) => {
    for (let i = width - 1; i >= 0; i--, bit++) {
      if ((value >>> i) & 1) {
        codewords[bit >>> 3] = (codewords[bit >>> 3] as number) | (0x80 >>> (bit & 7));
      }
    }
  };
  put(0b0100, 4);
  put(payload.length, headerBits(chosen) - 4);
  for (const byte of payload) put(byte, 8);

  // The terminator is up to four zero bits; decoders stop reading there, so
  // every whole byte after it is ours to choose.
  const terminated = Math.min(bit + 4, dataLen * 8);
  return {
    version: chosen,
    level,
    codewords,
    freeFromBit: Math.min(Math.ceil(terminated / 8) * 8, dataLen * 8),
    bytes: payload.length,
    maxBytes: byteCapacity(chosen, level),
  };
}
