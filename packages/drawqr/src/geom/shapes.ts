import { type Point, quantize } from "./point.js";

/** A line of constant width with round caps and joins. */
export interface Stroke {
  readonly type: "stroke";
  readonly points: readonly Point[];
  /** Line width in modules. */
  readonly width: number;
}

/** A filled region bounded by closed rings, using the non-zero winding rule. */
export interface Area {
  readonly type: "area";
  readonly rings: readonly (readonly Point[])[];
}

/** Ink without a role. This is what concepts return. */
export type Mark = Stroke | Area;

/**
 * What a piece of ink is for. Colours are assigned per role when rendering.
 * `text` covers the words and the caller's own ink.
 */
export type Role = "text" | "picture" | "module";

/** A mark together with what it is for. */
export type Shape = Mark & {
  readonly role: Role;
  /** The name the caller gave to a stroke of its ink. */
  readonly group?: string;
};

/** A round hole centred on a module. It removes all ink inside it. */
export interface Gap {
  readonly x: number;
  readonly y: number;
  readonly radius: number;
}

/** Snaps a mark to output precision and attaches its role and group. */
export function toShape(mark: Mark, role: Role, group?: string): Shape {
  const label = group === undefined ? { role } : { role, group };
  if (mark.type === "stroke") {
    return {
      type: "stroke",
      ...label,
      width: Math.round(mark.width * 100) / 100,
      points: mark.points.map(quantize),
    };
  }
  return { type: "area", ...label, rings: mark.rings.map((ring) => ring.map(quantize)) };
}
