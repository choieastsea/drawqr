import { Resvg } from "@resvg/resvg-js";

/** An RGBA bitmap, row by row. */
export interface Image {
  readonly data: Uint8ClampedArray;
  readonly width: number;
  readonly height: number;
}

/** Renders an SVG document to a bitmap `width` pixels wide, on white. */
export function rasterise(svg: string, width: number): Image {
  const rendered = new Resvg(svg, {
    fitTo: { mode: "width", value: width },
    background: "#ffffff",
  }).render();
  return {
    data: new Uint8ClampedArray(rendered.pixels),
    width: rendered.width,
    height: rendered.height,
  };
}
