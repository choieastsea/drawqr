import type { Picture } from "./picture.js";

/** A heart, as one filled outline. */
export const heart: Picture = {
  name: "heart",
  paths: [
    "M50 88C20 62 6 44 6 28C6 14 17 6 28 6C38 6 46 12 50 20C54 12 62 6 72 6C83 6 94 14 94 28C94 44 80 62 50 88Z",
  ],
};

/** A five-pointed star. */
export const star: Picture = {
  name: "star",
  paths: [
    "M50 6L61.2 36.6L93.7 37.8L68.1 57.9L77 89.2L50 71L23 89.2L31.9 57.9L6.3 37.8L38.8 36.6Z",
  ],
};
