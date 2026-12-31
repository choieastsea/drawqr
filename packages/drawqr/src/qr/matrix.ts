import type { BitMatrix } from "./bitMatrix.js";
import { maskBit } from "./mask.js";
import type { SymbolLayout } from "./symbolLayout.js";
import type { Level } from "./tables.js";

/** Writes an interleaved codeword stream into a symbol and applies the mask. */
export function buildMatrix(
  layout: SymbolLayout,
  level: Level,
  stream: Uint8Array,
  mask: number,
): BitMatrix {
  const matrix = layout.functionModules(level, mask);
  const size = layout.size;
  for (const [i, cell] of layout.dataCells.entries()) {
    const x = cell % size;
    const y = (cell - x) / size;
    const byte = stream[i >>> 3];
    const bit = byte === undefined ? false : ((byte >>> (7 - (i & 7))) & 1) === 1;
    matrix.set(x, y, bit !== maskBit(mask, x, y));
  }
  return matrix;
}
