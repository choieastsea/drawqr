/**
 * Seeded random numbers (mulberry32). The only source of randomness in the
 * engine, so that a seed fully determines the output.
 */
export class Rng {
  private state: number;

  constructor(seed: number) {
    this.state = seed >>> 0;
  }

  /** A float in `[0, 1)`. */
  next(): number {
    this.state = (this.state + 0x6d2b79f5) >>> 0;
    let t = this.state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  /** An integer in `[0, bound)`. */
  int(bound: number): number {
    return Math.floor(this.next() * bound);
  }

  /** A float in `[min, max)`. */
  range(min: number, max: number): number {
    return min + this.next() * (max - min);
  }

  /** An independent generator, so one consumer cannot shift another's sequence. */
  fork(): Rng {
    return new Rng(Math.floor(this.next() * 4294967296));
  }
}

/** A stable 32-bit hash (FNV-1a), used to derive a default seed from the input. */
export function hashBytes(bytes: Uint8Array, start = 0x811c9dc5): number {
  let hash = start >>> 0;
  for (const byte of bytes) {
    hash ^= byte;
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash;
}
