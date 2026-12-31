import { BitMatrix } from "./bitMatrix.js";
import { alignmentCenters, LEVEL_BITS, type Level, symbolSize } from "./tables.js";

/** Centre of a finder or alignment pattern, in module coordinates. */
export interface PatternCenter {
  readonly x: number;
  readonly y: number;
}

/**
 * Everything about a QR version that does not depend on the data: which
 * modules are function patterns, and the order in which the remaining modules
 * receive bits.
 */
export class SymbolLayout {
  readonly version: number;
  readonly size: number;
  readonly finders: readonly PatternCenter[];
  readonly alignments: readonly PatternCenter[];
  /**
   * Cell indices (`y * size + x`) of the non-function modules in bit order.
   * The first `8 * codewords` entries carry codeword bits, most significant
   * bit first; the rest are remainder bits, which are zero before masking.
   */
  readonly dataCells: Int32Array;

  private readonly reserved: BitMatrix;
  private readonly fixed: BitMatrix;

  constructor(version: number) {
    const size = symbolSize(version);
    this.version = version;
    this.size = size;
    this.reserved = new BitMatrix(size);
    this.fixed = new BitMatrix(size);
    this.finders = [
      { x: 3, y: 3 },
      { x: size - 4, y: 3 },
      { x: 3, y: size - 4 },
    ];
    this.alignments = this.alignmentPositions();
    this.drawFixedPatterns();
    this.dataCells = this.zigzag();
  }

  /** True for modules whose value is not taken from the codewords. */
  isFunction(x: number, y: number): boolean {
    return this.reserved.get(x, y);
  }

  /** True inside a finder (7 × 7) or alignment (5 × 5) pattern. */
  isPattern(x: number, y: number): boolean {
    for (const f of this.finders) {
      if (Math.abs(x - f.x) <= 3 && Math.abs(y - f.y) <= 3) return true;
    }
    for (const a of this.alignments) {
      if (Math.abs(x - a.x) <= 2 && Math.abs(y - a.y) <= 2) return true;
    }
    return false;
  }

  /** A matrix holding every function module for the given level and mask; data modules are light. */
  functionModules(level: Level, mask: number): BitMatrix {
    const matrix = this.fixed.clone();
    this.drawFormat(matrix, level, mask);
    return matrix;
  }

  private alignmentPositions(): PatternCenter[] {
    const centers = alignmentCenters(this.version);
    const last = centers.length - 1;
    const result: PatternCenter[] = [];
    for (const [j, y] of centers.entries()) {
      for (const [i, x] of centers.entries()) {
        const onFinder = (i === 0 && j === 0) || (i === 0 && j === last) || (i === last && j === 0);
        if (!onFinder) result.push({ x, y });
      }
    }
    return result;
  }

  private mark(x: number, y: number, dark: boolean): void {
    this.fixed.set(x, y, dark);
    this.reserved.set(x, y, true);
  }

  private drawFixedPatterns(): void {
    const size = this.size;
    for (let i = 0; i < size; i++) {
      this.mark(6, i, i % 2 === 0);
      this.mark(i, 6, i % 2 === 0);
    }
    for (const f of this.finders) {
      for (let dy = -4; dy <= 4; dy++) {
        for (let dx = -4; dx <= 4; dx++) {
          const x = f.x + dx;
          const y = f.y + dy;
          if (x < 0 || y < 0 || x >= size || y >= size) continue;
          const ring = Math.max(Math.abs(dx), Math.abs(dy));
          this.mark(x, y, ring !== 2 && ring !== 4);
        }
      }
    }
    for (const a of this.alignments) {
      for (let dy = -2; dy <= 2; dy++) {
        for (let dx = -2; dx <= 2; dx++) {
          this.mark(a.x + dx, a.y + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
        }
      }
    }
    // Reserve the format area; its bits depend on level and mask.
    for (const [x, y] of formatCells(size)) this.mark(x, y, false);
    this.mark(8, size - 8, true);
    this.drawVersion();
  }

  private drawVersion(): void {
    if (this.version < 7) return;
    let rem = this.version;
    for (let i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >>> 11) * 0x1f25);
    const bits = (this.version << 12) | rem;
    for (let i = 0; i < 18; i++) {
      const dark = ((bits >>> i) & 1) === 1;
      const a = this.size - 11 + (i % 3);
      const b = Math.floor(i / 3);
      this.mark(a, b, dark);
      this.mark(b, a, dark);
    }
  }

  private drawFormat(matrix: BitMatrix, level: Level, mask: number): void {
    const data = (LEVEL_BITS[level] << 3) | mask;
    let rem = data;
    for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
    const bits = ((data << 10) | rem) ^ 0x5412;
    for (const [i, [x, y]] of formatCells(this.size).entries()) {
      matrix.set(x, y, ((bits >>> (i % 15)) & 1) === 1);
    }
  }

  private zigzag(): Int32Array {
    const size = this.size;
    const cells: number[] = [];
    for (let right = size - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5;
      const upward = ((right + 1) & 2) === 0;
      for (let step = 0; step < size; step++) {
        const y = upward ? size - 1 - step : step;
        for (let j = 0; j < 2; j++) {
          const x = right - j;
          if (!this.reserved.get(x, y)) cells.push(y * size + x);
        }
      }
    }
    return Int32Array.from(cells);
  }
}

/**
 * Cells of both copies of the format information. Entry `i` and entry `i + 15`
 * hold bit `i`, least significant first.
 */
function formatCells(size: number): [number, number][] {
  const cells: [number, number][] = [];
  for (let i = 0; i <= 5; i++) cells.push([8, i]);
  cells.push([8, 7], [8, 8], [7, 8]);
  for (let i = 9; i < 15; i++) cells.push([14 - i, 8]);
  for (let i = 0; i < 8; i++) cells.push([size - 1 - i, 8]);
  for (let i = 8; i < 15; i++) cells.push([8, size - 15 + i]);
  return cells;
}
