import {
  checkColors,
  concepts,
  createQr,
  type Drawing,
  DrawQrError,
  type Fit,
  pictures,
  type StrokeSource,
  toSvg,
} from "drawqr";
import { fontStrokes } from "drawqr-strokes";
import defaultFontUrl from "../../../packages/strokes/test/fixtures/IndieFlower-Regular.ttf?url";

function element<T extends Element>(selector: string, type: new () => T): T {
  const found = document.querySelector(selector);
  if (!(found instanceof type)) throw new Error(`page is missing ${selector}`);
  return found;
}

const form = element("#controls", HTMLFormElement);
const preview = element("#preview", HTMLElement);
const report = element("#report", HTMLElement);
const problem = element("#problem", HTMLElement);
const seed = element('[name="seed"]', HTMLInputElement);

let strokes: StrokeSource | undefined;
let drawing: Drawing | undefined;
let svg = "";

function field(name: string): string {
  const value = new FormData(form).get(name);
  return typeof value === "string" ? value : "";
}

function colors() {
  return {
    text: field("colorText"),
    picture: field("colorPicture"),
    module: field("colorModule"),
    background: field("colorBackground"),
  };
}

/** Colours do not change the layout, so this only renders again. */
function paint(): void {
  if (!drawing) return;
  svg = toSvg(drawing, colors());
  preview.innerHTML = svg;
  const contrast = checkColors(colors());
  if (contrast.lowest < 4.5 || !contrast.darkOnLight) {
    problem.textContent = `Low contrast (${contrast.lowest.toFixed(1)}:1). Scanners need dark ink on a light background, 4.5:1 or more.`;
  }
}

/** Counts drawing requests, so a slow one cannot overwrite a newer result. */
let latest = 0;

async function draw(): Promise<void> {
  const request = ++latest;
  problem.textContent = "";
  try {
    if (!strokes) {
      const loaded = fontStrokes(await (await fetch(defaultFontUrl)).arrayBuffer());
      // A font the user chose while this one was loading wins.
      strokes ??= loaded;
    }
    const started = performance.now();
    const result = await createQr({
      data: field("data"),
      text: field("text"),
      strokes,
      concept: field("concept") === "bars" ? concepts.bars : concepts.doodle,
      fit: field("fit") as Fit | "auto",
      strokeWidth: Number(field("strokeWidth")),
      pictures: [pictures.heart, pictures.star],
      pictureCount: Number(field("pictureCount")),
      seed: Number(field("seed")),
    });
    if (request !== latest) return;
    drawing = result.drawing;
    report.textContent = `${(performance.now() - started).toFixed(0)} ms\n${JSON.stringify(result.report, null, 2)}`;
    paint();
  } catch (error) {
    if (!(error instanceof DrawQrError)) throw error;
    if (request !== latest) return;
    // Do not leave the previous symbol on screen or downloadable: it no longer matches the form.
    drawing = undefined;
    svg = "";
    preview.innerHTML = "";
    report.textContent = "";
    problem.textContent =
      error.code === "MISSING_GLYPH"
        ? `This font has no glyph for: ${error.missing.join(" ")}. Choose another font file.`
        : error.message;
  }
}

form.addEventListener("input", async (event) => {
  const target = event.target;
  if (target instanceof HTMLInputElement && target.type === "color") return paint();
  if (target instanceof HTMLInputElement && target.name === "font" && target.files?.[0]) {
    strokes = fontStrokes(await target.files[0].arrayBuffer());
  }
  await draw();
});

document.querySelector("#shuffle")?.addEventListener("click", () => {
  seed.value = String(Math.floor(Math.random() * 1_000_000));
  void draw();
});

document.querySelector("#download")?.addEventListener("click", () => {
  if (!svg) return;
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
  link.download = "drawqr.svg";
  link.click();
  URL.revokeObjectURL(link.href);
});

void draw();
