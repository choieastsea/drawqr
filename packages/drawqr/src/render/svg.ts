import type { Drawing } from "../drawing.js";
import type { Point } from "../geom/point.js";
import { hashBytes } from "../geom/rng.js";
import type { Role } from "../geom/shapes.js";
import { utf8 } from "../utf8.js";
import { type Colors, resolveColors } from "./color.js";

/** Light modules required around the symbol on every side. */
const QUIET_ZONE = 4;

/** Painting order: modules at the bottom, text on top. */
const ROLES: readonly Role[] = ["module", "picture", "text"];

/** A number as the SVG carries it: two decimals at most, never an exponent. */
function num(value: number): string {
  return String(Math.round(value * 100) / 100);
}

function polyline(points: readonly Point[]): string {
  const [first, ...rest] = points;
  if (!first) return "";
  // A lone point still shows as a dot, because line caps are round.
  if (rest.length === 0) return `M${num(first[0])} ${num(first[1])}h0`;
  return `M${num(first[0])} ${num(first[1])}${rest.map((p) => `L${num(p[0])} ${num(p[1])}`).join("")}`;
}

/**
 * Renders a drawing as an SVG document with a quiet zone of four modules.
 * Only numbers produced here and validated colours are written into the
 * markup, so the result is safe to insert into a page.
 */
export function toSvg(drawing: Drawing, colors?: Partial<Colors>): string {
  const palette = resolveColors(colors);
  const side = drawing.size + QUIET_ZONE * 2;
  const parts: string[] = [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${side} ${side}">`,
  ];
  if (palette.background !== "none") {
    parts.push(`<rect width="${side}" height="${side}" fill="${palette.background}"/>`);
  }

  let mask = "";
  if (drawing.gaps.length > 0) {
    const circles = drawing.gaps
      .map((gap) => `<circle cx="${num(gap.x)}" cy="${num(gap.y)}" r="${num(gap.radius)}"/>`)
      .join("");
    // Derived from the content, so two symbols inlined in one page do not share a mask by accident.
    const id = `drawqr-${hashBytes(utf8(circles), hashBytes(drawing.modules)).toString(36)}`;
    parts.push(
      `<defs><mask id="${id}" maskUnits="userSpaceOnUse" x="0" y="0" width="${drawing.size}" height="${drawing.size}">`,
      `<rect width="${drawing.size}" height="${drawing.size}" fill="#fff"/><g fill="#000">${circles}</g></mask></defs>`,
    );
    mask = ` mask="url(#${id})"`;
  }

  parts.push(
    `<g transform="translate(${QUIET_ZONE} ${QUIET_ZONE})"${mask} stroke-linecap="round" stroke-linejoin="round">`,
  );
  const groups = new Map(Object.entries(palette.groups ?? {}));
  for (const role of ROLES) {
    let colour = palette[role];
    let group: string | undefined;
    const linesByWidth = new Map<number, string[]>();
    const flush = () => {
      for (const [width, lines] of linesByWidth) {
        parts.push(
          `<path fill="none" stroke="${colour}" stroke-width="${num(width)}" d="${lines.join("")}"/>`,
        );
      }
      linesByWidth.clear();
    };
    for (const shape of drawing.shapes) {
      if (shape.role !== role) continue;
      if (shape.group !== group) {
        // Groups may cross, so each run is painted before the next one starts.
        flush();
        group = shape.group;
        colour = (group === undefined ? undefined : groups.get(group)) ?? palette[role];
      }
      if (shape.type === "area") {
        const d = shape.rings.map((ring) => `${polyline(ring)}Z`).join("");
        parts.push(`<path fill="${colour}" d="${d}"/>`);
        continue;
      }
      const lines = linesByWidth.get(shape.width) ?? [];
      lines.push(polyline(shape.points));
      linesByWidth.set(shape.width, lines);
    }
    flush();
  }
  parts.push("</g></svg>");
  return parts.join("");
}
