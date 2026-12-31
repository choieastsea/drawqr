/** Reed-Solomon error correction over GF(2^8) with the QR polynomial 0x11D. */

const EXP = new Uint8Array(510);
const LOG = new Uint8Array(256);
for (let i = 0, x = 1; i < 255; i++) {
  EXP[i] = x;
  EXP[i + 255] = x;
  LOG[x] = i;
  x <<= 1;
  if (x & 0x100) x ^= 0x11d;
}

function mul(a: number, b: number): number {
  if (a === 0 || b === 0) return 0;
  return EXP[(LOG[a] as number) + (LOG[b] as number)] as number;
}

const generators = new Map<number, Uint8Array>();

/** Coefficients of the generator polynomial, highest power first, leading 1 omitted. */
function generator(degree: number): Uint8Array {
  const cached = generators.get(degree);
  if (cached) return cached;
  const poly = new Uint8Array(degree);
  poly[degree - 1] = 1;
  let root = 1;
  for (let i = 0; i < degree; i++) {
    for (let j = 0; j < degree; j++) {
      poly[j] = mul(poly[j] as number, root) ^ (j + 1 < degree ? (poly[j + 1] as number) : 0);
    }
    root = mul(root, 2);
  }
  generators.set(degree, poly);
  return poly;
}

/** Error-correction codewords for `data`. The mapping is linear over GF(2). */
export function eccFor(data: Uint8Array, eccLen: number): Uint8Array {
  const gen = generator(eccLen);
  const ecc = new Uint8Array(eccLen);
  for (const byte of data) {
    const factor = byte ^ (ecc[0] as number);
    ecc.copyWithin(0, 1);
    ecc[eccLen - 1] = 0;
    for (let i = 0; i < eccLen; i++) {
      ecc[i] = (ecc[i] as number) ^ mul(gen[i] as number, factor);
    }
  }
  return ecc;
}
