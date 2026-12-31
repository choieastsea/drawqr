import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import jsQRModule from "jsqr";
import { prepareZXingModule, readBarcodes } from "zxing-wasm/reader";
import type { Image } from "./image.js";

/** Reads a symbol from a bitmap and returns its text, or `null` when it cannot. */
export type Decoder = (image: Image) => Promise<string | null>;

// jsqr is CommonJS with a `default` property; bundlers and Node disagree on how to import it.
type JsQR = typeof jsQRModule.default;
const jsQR: JsQR =
  typeof jsQRModule === "function" ? (jsQRModule as unknown as JsQR) : jsQRModule.default;

const jsqr: Decoder = async (image) => {
  const result = jsQR(image.data, image.width, image.height);
  return result ? new TextDecoder().decode(Uint8Array.from(result.binaryData)) : null;
};

// By default zxing-wasm downloads its binary from a CDN. Use the installed copy, so
// decoding works offline and sends nothing out.
const wasm = readFileSync(
  createRequire(import.meta.url).resolve("zxing-wasm/reader/zxing_reader.wasm"),
);
prepareZXingModule({
  overrides: { wasmBinary: wasm.buffer.slice(wasm.byteOffset, wasm.byteOffset + wasm.byteLength) },
});

const zxing: Decoder = async (image) => {
  // zxing-wasm asks for a DOM ImageData but only reads these three fields.
  const input = image as unknown as Parameters<typeof readBarcodes>[0];
  const [result] = await readBarcodes(input, { formats: ["QRCode"], tryHarder: true });
  return result?.isValid ? new TextDecoder().decode(result.bytes) : null;
};

/** The decoders every symbol is tested with. They fail on different inputs. */
export const decoders: Readonly<Record<string, Decoder>> = { jsqr, zxing };
