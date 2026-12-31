import type { Rng } from "../geom/rng.js";
import type { Mark } from "../geom/shapes.js";

/** What a concept is given to draw with. Coordinates are in modules. */
export interface ConceptContext {
  /** Modules per side. */
  readonly size: number;
  /** Line width chosen by the caller, in modules. The engine guarantees 0.4 to 0.6. */
  readonly strokeWidth: number;
  /**
   * Diameter, in modules, for a mark that covers one module on its own. It is
   * larger than `strokeWidth` because a lone dot is the first thing a blurred
   * photo loses.
   */
  readonly dotWidth: number;
  /** The only source of randomness a concept may use. */
  readonly rng: Rng;
  /** Whether module `(x, y)` is dark in the finished symbol. False outside the grid. */
  isDark(x: number, y: number): boolean;
  /**
   * Whether the concept must put ink on the centre of module `(x, y)`: it is
   * dark and nothing else covers it yet. False outside the grid.
   */
  needsInk(x: number, y: number): boolean;
}

/**
 * A way of drawing the modules that text, pictures and function patterns
 * leave over. Two rules: cover the centre of every module that needs ink,
 * and keep ink off the centre of every light module. The engine checks both.
 */
export interface Concept {
  readonly name: string;
  draw(context: ConceptContext): Mark[];
}
