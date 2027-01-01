import { describe, expect, it } from "vitest";
import { blur, darken, type Image, rotate } from "../src/index.js";

/** A white image with the given pixels black. */
function image(width: number, height: number, black: readonly [number, number][] = []): Image {
  const data = new Uint8ClampedArray(width * height * 4).fill(255);
  for (const [x, y] of black) data.fill(0, (y * width + x) * 4, (y * width + x) * 4 + 3);
  return { width, height, data };
}

/** How far the pixel is from white, 0 to 255. */
function darkness(img: Image, x: number, y: number): number {
  return 255 - (img.data[(y * img.width + x) * 4] as number);
}

function block(x0: number, y0: number, side: number): [number, number][] {
  const pixels: [number, number][] = [];
  for (let y = y0; y < y0 + side; y++) for (let x = x0; x < x0 + side; x++) pixels.push([x, y]);
  return pixels;
}

describe("blur", () => {
  const sharp = image(41, 41, block(18, 18, 5));
  const soft = blur(sharp, 2);

  it("leaves a flat image as it is", () => {
    expect(blur(image(9, 9), 3).data).toEqual(image(9, 9).data);
  });

  it("spreads ink without adding or removing any", () => {
    let before = 0;
    let after = 0;
    for (let y = 0; y < 41; y++) {
      for (let x = 0; x < 41; x++) {
        before += darkness(sharp, x, y);
        after += darkness(soft, x, y);
      }
    }
    expect(Math.abs(after - before) / before).toBeLessThan(0.03);
    expect(darkness(soft, 20, 20)).toBeLessThan(255);
    expect(darkness(soft, 16, 20)).toBeGreaterThan(0);
  });

  it("is darkest in the middle and the same on every side", () => {
    expect(darkness(soft, 20, 20)).toBeGreaterThan(darkness(soft, 17, 20));
    expect(darkness(soft, 17, 20)).toBe(darkness(soft, 23, 20));
    expect(darkness(soft, 17, 20)).toBe(darkness(soft, 20, 17));
  });

  it("reaches no farther than three passes of its radius", () => {
    expect(darkness(soft, 18 - 7, 20)).toBe(0);
    expect(darkness(soft, 20, 22 + 7)).toBe(0);
  });

  it("keeps the image opaque", () => {
    expect(soft.data[3]).toBe(255);
  });
});

describe("darken", () => {
  const dim = darken(image(2, 1, [[0, 0]]));

  it("squeezes black and white into a narrow dim range", () => {
    expect([...dim.data]).toEqual([35, 35, 35, 255, 124, 124, 124, 255]);
  });

  it("does not change the image it was given", () => {
    const original = image(2, 1, [[0, 0]]);
    darken(original);
    expect(original.data).toEqual(image(2, 1, [[0, 0]]).data);
  });
});

describe("rotate", () => {
  it("turns a mark on the left to the top on a quarter turn", () => {
    const turned = rotate(image(9, 9, [[2, 4]]), 90);
    expect(darkness(turned, 4, 2)).toBe(255);
    expect(darkness(turned, 2, 4)).toBe(0);
  });

  it("fills the corners a turn uncovers with white", () => {
    const all = rotate(image(21, 21, block(0, 0, 21)), 45);
    expect(darkness(all, 10, 10)).toBe(255);
    expect(darkness(all, 0, 0)).toBe(0);
    expect(darkness(all, 20, 20)).toBe(0);
  });
});
