import jsQRModule from "jsqr";
import type { BitMatrix } from "../../src/qr/bitMatrix.js";

// jsqr is CommonJS with a `default` property; bundlers and Node disagree on how to import it.
type JsQR = typeof jsQRModule.default;
const jsQR: JsQR =
  typeof jsQRModule === "function" ? (jsQRModule as unknown as JsQR) : jsQRModule.default;

/** Draws the matrix as plain squares with a quiet zone and reads it back. */
export function decodeMatrix(matrix: BitMatrix, scale = 6): Uint8Array | null {
  const quiet = 4;
  const side = (matrix.size + quiet * 2) * scale;
  const rgba = new Uint8ClampedArray(side * side * 4).fill(255);
  for (let py = 0; py < side; py++) {
    for (let px = 0; px < side; px++) {
      const dark = matrix.get(Math.floor(px / scale) - quiet, Math.floor(py / scale) - quiet);
      if (dark) rgba.fill(0, (py * side + px) * 4, (py * side + px) * 4 + 3);
    }
  }
  const result = jsQR(rgba, side, side);
  return result ? Uint8Array.from(result.binaryData) : null;
}
