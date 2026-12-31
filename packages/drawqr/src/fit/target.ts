/**
 * The colour each module should have for the artwork to read well, with a
 * weight saying how much it matters. Modules nobody asked about are free.
 */
export class Target {
  readonly size: number;
  private readonly dark: Uint8Array;
  private readonly weights: Float32Array;

  constructor(size: number) {
    this.size = size;
    this.dark = new Uint8Array(size * size);
    this.weights = new Float32Array(size * size);
  }

  /** Asks for a colour. When two requests meet, the heavier one wins; the first wins a tie. */
  want(x: number, y: number, dark: boolean, weight: number): void {
    if (x < 0 || y < 0 || x >= this.size || y >= this.size || weight <= 0) return;
    const i = y * this.size + x;
    if (weight <= (this.weights[i] as number)) return;
    this.weights[i] = weight;
    this.dark[i] = dark ? 1 : 0;
  }

  /** Weight of the request for cell `index` (`y * size + x`); 0 when the module is free. */
  weightAt(index: number): number {
    return this.weights[index] as number;
  }

  /** The requested colour for cell `index`. Meaningful only when `weightAt` is positive. */
  darkAt(index: number): boolean {
    return this.dark[index] === 1;
  }
}
