import type { Image } from "./image.js";

/** Averages each pixel with its neighbours within `radius`, three times, which approximates a Gaussian blur. */
export function blur(image: Image, radius: number): Image {
  const { width, height } = image;
  let source = Float32Array.from(image.data);
  const pass = (horizontal: boolean) => {
    const out = new Float32Array(source.length);
    const span = horizontal ? width : height;
    const lines = horizontal ? height : width;
    for (let line = 0; line < lines; line++) {
      for (let channel = 0; channel < 4; channel++) {
        const at = (i: number) => {
          const clamped = Math.max(0, Math.min(span - 1, i));
          const pixel = horizontal ? line * width + clamped : clamped * width + line;
          return pixel * 4 + channel;
        };
        let sum = 0;
        for (let i = -radius; i <= radius; i++) sum += source[at(i)] as number;
        for (let i = 0; i < span; i++) {
          out[at(i)] = sum / (2 * radius + 1);
          sum += (source[at(i + radius + 1)] as number) - (source[at(i - radius)] as number);
        }
      }
    }
    source = out;
  };
  for (let round = 0; round < 3; round++) {
    pass(true);
    pass(false);
  }
  return { width, height, data: Uint8ClampedArray.from(source) };
}

/** Squeezes brightness into a dim, low-contrast range, like a photo taken in poor light. */
export function darken(image: Image): Image {
  const data = image.data.slice();
  for (let i = 0; i < data.length; i += 4) {
    for (let channel = 0; channel < 3; channel++) {
      data[i + channel] = 35 + (data[i + channel] as number) * 0.35;
    }
  }
  return { ...image, data };
}

/** Rotates the image about its centre by `degrees`, filling uncovered corners with white. */
export function rotate(image: Image, degrees: number): Image {
  const { width, height } = image;
  const data = new Uint8ClampedArray(width * height * 4).fill(255);
  const angle = (degrees * Math.PI) / 180;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const cx = (width - 1) / 2;
  const cy = (height - 1) / 2;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const sx = cos * (x - cx) + sin * (y - cy) + cx;
      const sy = -sin * (x - cx) + cos * (y - cy) + cy;
      const x0 = Math.floor(sx);
      const y0 = Math.floor(sy);
      if (x0 < 0 || y0 < 0 || x0 + 1 >= width || y0 + 1 >= height) continue;
      const fx = sx - x0;
      const fy = sy - y0;
      for (let channel = 0; channel < 3; channel++) {
        const at = (px: number, py: number) =>
          image.data[(py * width + px) * 4 + channel] as number;
        data[(y * width + x) * 4 + channel] =
          at(x0, y0) * (1 - fx) * (1 - fy) +
          at(x0 + 1, y0) * fx * (1 - fy) +
          at(x0, y0 + 1) * (1 - fx) * fy +
          at(x0 + 1, y0 + 1) * fx * fy;
      }
    }
  }
  return { width, height, data };
}
