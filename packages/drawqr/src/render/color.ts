import { DrawQrError } from "../errors.js";

/** One colour per role, plus the background. */
export interface Colors {
  readonly text: string;
  readonly picture: string;
  readonly module: string;
  /** A hex colour, or `"none"` for a transparent background. */
  readonly background: string;
  /** Colours for the groups named in `ink`. A group without one is drawn in `text`. */
  readonly groups?: Readonly<Record<string, string>>;
}

const DEFAULT_COLORS: Colors = {
  text: "#000000",
  picture: "#000000",
  module: "#000000",
  background: "#ffffff",
};

const HEX = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;

/** Red, green and blue from 0 to 255. Only `#rgb` and `#rrggbb` are accepted. */
function parseHex(value: string, name: string): [number, number, number] {
  if (typeof value !== "string" || !HEX.test(value)) {
    throw new DrawQrError("INVALID_OPTION", `${name} must be a hex colour such as #17130a`);
  }
  const digits = value.length === 4 ? value.replace(/[0-9a-f]/gi, "$&$&") : value;
  const n = Number.parseInt(digits.slice(1), 16);
  return [n >>> 16, (n >>> 8) & 0xff, n & 0xff];
}

/**
 * Fills in defaults and validates every colour. The strict format is also
 * what makes the colours safe to write into SVG.
 */
export function resolveColors(colors: Partial<Colors> = {}): Colors {
  const resolved = { ...DEFAULT_COLORS, ...colors };
  parseHex(resolved.text, "text");
  parseHex(resolved.picture, "picture");
  parseHex(resolved.module, "module");
  if (resolved.background !== "none") parseHex(resolved.background, "background");
  for (const [name, value] of Object.entries(resolved.groups ?? {})) parseHex(value, name);
  return resolved;
}

/** Relative luminance as defined by WCAG 2. */
function luminance([r, g, b]: [number, number, number]): number {
  const channel = (v: number) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

/** Contrast ratio of each ink colour against the background, from 1 to 21. */
export interface ColorCheck {
  readonly text: number;
  readonly picture: number;
  readonly module: number;
  /** The smallest of these and of every colour in `groups`. Scanners struggle below 4.5; aim for 7 or more. */
  readonly lowest: number;
  /** False when the inks are lighter than the background, which many scanners cannot read. */
  readonly darkOnLight: boolean;
}

/**
 * Measures how well the inks stand out from the background. A transparent
 * background is measured as white. The engine never refuses a colour for
 * being faint; that decision belongs to the application.
 */
export function checkColors(colors: Partial<Colors> = {}): ColorCheck {
  const resolved = resolveColors(colors);
  const background = luminance(
    resolved.background === "none" ? [255, 255, 255] : parseHex(resolved.background, "background"),
  );
  let darkOnLight = true;
  const ratio = (value: string, name: string) => {
    const ink = luminance(parseHex(value, name));
    if (ink > background) darkOnLight = false;
    return (Math.max(ink, background) + 0.05) / (Math.min(ink, background) + 0.05);
  };
  const text = ratio(resolved.text, "text");
  const picture = ratio(resolved.picture, "picture");
  const module = ratio(resolved.module, "module");
  const groups = Object.entries(resolved.groups ?? {}).map(([name, value]) => ratio(value, name));
  return { text, picture, module, lowest: Math.min(text, picture, module, ...groups), darkOnLight };
}
