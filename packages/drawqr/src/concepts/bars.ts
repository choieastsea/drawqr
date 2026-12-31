import type { Mark } from "../geom/shapes.js";
import type { Concept } from "./concept.js";

/** Joins neighbouring modules in a row into a horizontal bar; a lone module becomes a dot. */
export const bars: Concept = {
  name: "bars",
  draw({ size, strokeWidth, dotWidth, needsInk }) {
    const marks: Mark[] = [];
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        if (!needsInk(x, y)) continue;
        let end = x;
        while (needsInk(end + 1, y)) end++;
        if (end === x) {
          marks.push({ type: "stroke", width: dotWidth, points: [[x + 0.5, y + 0.5]] });
        } else {
          marks.push({
            type: "stroke",
            width: strokeWidth,
            points: [
              [x + 0.5, y + 0.5],
              [end + 0.5, y + 0.5],
            ],
          });
        }
        x = end;
      }
    }
    return marks;
  },
};
