import { type Decoder, decoders } from "./decoders.js";
import { blur, darken, rotate } from "./degrade.js";
import { type Image, rasterise } from "./image.js";

/** Width of the bitmap symbols are rendered to before they are degraded. */
const WIDTH = 600;

/** Ways a symbol is shown to the decoders, from a clean render to rough handling. */
export const conditions: Readonly<Record<string, (svg: string) => Image>> = {
  original: (svg) => rasterise(svg, WIDTH),
  small: (svg) => rasterise(svg, WIDTH / 4),
  blurred: (svg) => blur(rasterise(svg, WIDTH), 3),
  dark: (svg) => darken(rasterise(svg, WIDTH)),
  tilted: (svg) => rotate(rasterise(svg, WIDTH), 12),
  rotated: (svg) => rotate(rasterise(svg, WIDTH), 90),
};

export interface ScanResult {
  readonly condition: string;
  readonly decoder: string;
  /** What the decoder read, or `null`. */
  readonly text: string | null;
}

/** Shows an SVG symbol to every decoder under every condition. */
export async function scan(svg: string): Promise<ScanResult[]> {
  const results: ScanResult[] = [];
  for (const [condition, prepare] of Object.entries(conditions)) {
    const image = prepare(svg);
    for (const [decoder, decode] of Object.entries(decoders) as [string, Decoder][]) {
      results.push({ condition, decoder, text: await decode(image) });
    }
  }
  return results;
}
