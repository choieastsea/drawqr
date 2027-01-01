import { describe, expect, it } from "vitest";
import { rasterise } from "../src/index.js";

describe("rasterise", () => {
  const svg =
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 2 1"><rect width="1" height="1"/></svg>';
  const image = rasterise(svg, 20);

  it("scales to the width asked for and keeps the proportions", () => {
    expect([image.width, image.height]).toEqual([20, 10]);
    expect(image.data).toHaveLength(20 * 10 * 4);
  });

  it("draws the ink and puts white where the SVG is empty", () => {
    expect([...image.data.slice(5 * 20 * 4 + 5 * 4, 5 * 20 * 4 + 5 * 4 + 4)]).toEqual([
      0, 0, 0, 255,
    ]);
    expect([...image.data.slice(5 * 20 * 4 + 15 * 4, 5 * 20 * 4 + 15 * 4 + 4)]).toEqual([
      255, 255, 255, 255,
    ]);
  });
});
