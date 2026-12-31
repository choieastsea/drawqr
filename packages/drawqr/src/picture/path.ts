import { DrawQrError } from "../errors.js";
import type { Point } from "../geom/point.js";

/** Straight pieces per curve segment. Pictures are a few modules wide, so this is plenty. */
const CURVE_PIECES = 12;

const NUMBER = /[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/y;
const SEPARATOR = /[\s,]*/y;
const ARITY: Record<string, number> = {
  M: 2,
  L: 2,
  H: 1,
  V: 1,
  C: 6,
  S: 4,
  Q: 4,
  T: 2,
  A: 7,
  Z: 0,
};

function invalid(detail: string): DrawQrError {
  return new DrawQrError("INVALID_OPTION", `invalid picture path: ${detail}`);
}

/** Reads path data strictly: commands and numbers only, nothing else gets through. */
class PathReader {
  private position = 0;

  constructor(private readonly text: string) {}

  private skip(): void {
    SEPARATOR.lastIndex = this.position;
    SEPARATOR.exec(this.text);
    this.position = SEPARATOR.lastIndex;
  }

  /** The next command letter, or undefined when the next token is not one. */
  command(): string | undefined {
    this.skip();
    const char = this.text[this.position];
    if (char === undefined || ARITY[char.toUpperCase()] === undefined) return undefined;
    this.position++;
    return char;
  }

  done(): boolean {
    this.skip();
    return this.position >= this.text.length;
  }

  hasNumber(): boolean {
    this.skip();
    NUMBER.lastIndex = this.position;
    return NUMBER.test(this.text);
  }

  number(): number {
    this.skip();
    NUMBER.lastIndex = this.position;
    const match = NUMBER.exec(this.text);
    if (!match) throw invalid(`expected a number at offset ${this.position}`);
    this.position = NUMBER.lastIndex;
    return Number(match[0]);
  }

  /** Arc flags are single digits and may be written without separators. */
  flag(): boolean {
    this.skip();
    const char = this.text[this.position];
    if (char !== "0" && char !== "1")
      throw invalid(`expected an arc flag at offset ${this.position}`);
    this.position++;
    return char === "1";
  }
}

function cubic(p0: Point, p1: Point, p2: Point, p3: Point, out: Point[]): void {
  for (let i = 1; i <= CURVE_PIECES; i++) {
    const t = i / CURVE_PIECES;
    const u = 1 - t;
    const a = u * u * u;
    const b = 3 * u * u * t;
    const c = 3 * u * t * t;
    const d = t * t * t;
    out.push([
      a * p0[0] + b * p1[0] + c * p2[0] + d * p3[0],
      a * p0[1] + b * p1[1] + c * p2[1] + d * p3[1],
    ]);
  }
}

/** An elliptical arc, converted from SVG's endpoint form to centre form and sampled. */
function ellipse(
  from: Point,
  rx: number,
  ry: number,
  rotation: number,
  large: boolean,
  sweep: boolean,
  to: Point,
  out: Point[],
): void {
  if (rx === 0 || ry === 0 || (from[0] === to[0] && from[1] === to[1])) {
    out.push(to);
    return;
  }
  const phi = (rotation * Math.PI) / 180;
  const cos = Math.cos(phi);
  const sin = Math.sin(phi);
  const hx = (from[0] - to[0]) / 2;
  const hy = (from[1] - to[1]) / 2;
  const x1 = cos * hx + sin * hy;
  const y1 = -sin * hx + cos * hy;
  let a = Math.abs(rx);
  let b = Math.abs(ry);
  const stretch = (x1 * x1) / (a * a) + (y1 * y1) / (b * b);
  if (stretch > 1) {
    a *= Math.sqrt(stretch);
    b *= Math.sqrt(stretch);
  }
  const numerator = a * a * b * b - a * a * y1 * y1 - b * b * x1 * x1;
  const factor =
    (large === sweep ? -1 : 1) *
    Math.sqrt(Math.max(0, numerator / (a * a * y1 * y1 + b * b * x1 * x1)));
  const cx1 = (factor * a * y1) / b;
  const cy1 = (-factor * b * x1) / a;
  const cx = cos * cx1 - sin * cy1 + (from[0] + to[0]) / 2;
  const cy = sin * cx1 + cos * cy1 + (from[1] + to[1]) / 2;
  const start = Math.atan2((y1 - cy1) / b, (x1 - cx1) / a);
  let delta = Math.atan2((-y1 - cy1) / b, (-x1 - cx1) / a) - start;
  if (sweep && delta < 0) delta += 2 * Math.PI;
  if (!sweep && delta > 0) delta -= 2 * Math.PI;
  const pieces = Math.max(1, Math.ceil((Math.abs(delta) / (Math.PI / 2)) * CURVE_PIECES));
  for (let i = 1; i < pieces; i++) {
    const angle = start + (delta * i) / pieces;
    const ex = a * Math.cos(angle);
    const ey = b * Math.sin(angle);
    out.push([cos * ex - sin * ey + cx, sin * ex + cos * ey + cy]);
  }
  out.push(to);
}

/**
 * Converts SVG path data into closed rings of straight segments. Every
 * subpath is treated as closed, since pictures are filled.
 */
export function parsePath(data: string): Point[][] {
  const reader = new PathReader(data);
  const rings: Point[][] = [];
  let ring: Point[] = [];
  let start: Point = [0, 0];
  let at: Point = [0, 0];
  /** Second control point of the previous curve, for the smooth commands. */
  let handle: Point | undefined;
  let handleKind = "";
  let started = false;

  const close = () => {
    if (ring.length >= 3) rings.push(ring);
    ring = [];
  };

  while (!reader.done()) {
    const letter = reader.command();
    if (letter === undefined) throw invalid("expected a command");
    const kind = letter.toUpperCase();
    const relative = letter !== kind;
    if (!started && kind !== "M") throw invalid("path must start with M");
    started = true;
    if (kind === "Z") {
      close();
      at = start;
      handle = undefined;
      continue;
    }
    // Drawing on after a close starts a new subpath where the closed one began.
    if (ring.length === 0 && kind !== "M") ring.push(at);
    let first = true;
    do {
      const ox = relative ? at[0] : 0;
      const oy = relative ? at[1] : 0;
      const point = (): Point => [reader.number() + ox, reader.number() + oy];
      const reflected: Point =
        handle && handleKind === (kind === "S" ? "C" : "Q")
          ? [2 * at[0] - handle[0], 2 * at[1] - handle[1]]
          : at;
      handle = undefined;
      if (kind === "M" && first) {
        close();
        at = point();
        start = at;
        ring.push(at);
      } else if (kind === "M" || kind === "L") {
        at = point();
        ring.push(at);
      } else if (kind === "H") {
        at = [reader.number() + ox, at[1]];
        ring.push(at);
      } else if (kind === "V") {
        at = [at[0], reader.number() + oy];
        ring.push(at);
      } else if (kind === "C" || kind === "S") {
        const c1 = kind === "C" ? point() : reflected;
        const c2 = point();
        const end = point();
        cubic(at, c1, c2, end, ring);
        handle = c2;
        handleKind = "C";
        at = end;
      } else if (kind === "Q" || kind === "T") {
        const c = kind === "Q" ? point() : reflected;
        const end = point();
        // A quadratic curve is a cubic whose controls sit two thirds of the way to `c`.
        cubic(
          at,
          [at[0] + (2 / 3) * (c[0] - at[0]), at[1] + (2 / 3) * (c[1] - at[1])],
          [end[0] + (2 / 3) * (c[0] - end[0]), end[1] + (2 / 3) * (c[1] - end[1])],
          end,
          ring,
        );
        handle = c;
        handleKind = "Q";
        at = end;
      } else {
        const rx = reader.number();
        const ry = reader.number();
        const rotation = reader.number();
        const large = reader.flag();
        const sweep = reader.flag();
        const end = point();
        ellipse(at, rx, ry, rotation, large, sweep, end, ring);
        at = end;
      }
      first = false;
    } while (reader.hasNumber());
  }
  close();
  for (const points of rings) {
    for (const [x, y] of points) {
      if (!Number.isFinite(x) || !Number.isFinite(y)) throw invalid("coordinates must be finite");
    }
  }
  return rings;
}
