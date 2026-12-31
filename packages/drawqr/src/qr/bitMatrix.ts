/** A square grid of booleans, one byte per cell. */
export class BitMatrix {
  readonly size: number;
  private readonly cells: Uint8Array;

  constructor(size: number, cells?: Uint8Array) {
    if (cells && cells.length !== size * size) {
      throw new RangeError("cell count does not match size");
    }
    this.size = size;
    this.cells = cells ?? new Uint8Array(size * size);
  }

  /** False outside the grid, so callers can probe neighbours without bounds checks. */
  get(x: number, y: number): boolean {
    if (x < 0 || y < 0 || x >= this.size || y >= this.size) return false;
    return this.cells[y * this.size + x] === 1;
  }

  set(x: number, y: number, value: boolean): void {
    if (x < 0 || y < 0 || x >= this.size || y >= this.size) {
      throw new RangeError(`cell out of range: ${x},${y}`);
    }
    this.cells[y * this.size + x] = value ? 1 : 0;
  }

  clone(): BitMatrix {
    return new BitMatrix(this.size, this.cells.slice());
  }

  /** Row-major copy of the cells, one byte each. */
  toBytes(): Uint8Array {
    return this.cells.slice();
  }
}
