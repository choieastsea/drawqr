# drawqr.js

> Draw scannable QR codes with words in any language.

drawqr turns a link and a short phrase into a QR symbol whose modules are drawn
as handwriting, doodles and bars instead of squares. It runs entirely in your
process, in Node or in the browser, and returns SVG.

> [!WARNING]
> Pre-release. The API can change in any 0.x version, and the output has been
> checked against software decoders only. Scan the result with a real phone
> before you print it.

## Features

- **Words inside the symbol.** Text is converted to strokes and laid over the
  modules. Padding bits are chosen so the modules agree with the strokes.
- **Any script.** The engine only sees strokes, so it does not care which
  language produced them.
- **Concepts.** One engine, several ways of drawing the remaining modules:
  `doodle` and `bars` are built in, and you can write your own.
- **Checked output.** Every drawing is sampled at each module centre and
  compared with the QR matrix before it is returned. The result never relies
  on error correction to be readable.
- **Deterministic.** The same input and `seed` produce the same SVG, byte for
  byte.
- **No runtime dependencies** in the core package. No network, no DOM.

## Install

```sh
npm install drawqr drawqr-strokes
```

`drawqr` is the engine. `drawqr-strokes` converts font files into strokes; you
can leave it out if you bring your own stroke data.

## Quick start

```ts
import { createQr, toSvg, concepts, payload } from "drawqr";
import { fontStrokes } from "drawqr-strokes";

const font = await fetch("/fonts/NanumPenScript-Regular.ttf").then((r) => r.arrayBuffer());

const { drawing, report } = await createQr({
  data: payload.url("https://example.com"),
  text: "안녕!\n만나서\n반가워",
  strokes: await fontStrokes(font),
  concept: concepts.doodle,
  seed: 7,
});

const svg = toSvg(drawing, { text: "#17130a", module: "#17130a" });
```

Changing colours does not need a new layout. Call `toSvg` again with the same
`drawing`.

## API

### `createQr(input): Promise<QrResult>`

| Option         | Type                         | Default            | Meaning                                                       |
| -------------- | ---------------------------- | ------------------ | ------------------------------------------------------------- |
| `data`         | `string \| Uint8Array`       | required           | What the symbol encodes. Strings are stored as UTF-8.         |
| `text`         | `string`                     | none               | The visible words. Lines are separated with `\n`.             |
| `strokes`      | `StrokeSource`               | none               | How `text` becomes strokes. Required when `text` is set.      |
| `concept`      | `Concept`                    | `concepts.doodle`  | How modules not covered by text or pictures are drawn.        |
| `fit`          | `"bend" \| "keep" \| "auto"` | `"auto"`           | Bend strokes around light modules, or keep them and cut dots. |
| `pictures`     | `Picture[]`                  | `[]`               | Filled shapes placed among the modules.                       |
| `pictureCount` | `number`                     | `pictures.length`  | How many pictures to place.                                   |
| `strokeWidth`  | `number`                     | `0.6`              | Line width in modules, from 0.4 to 0.6.                       |
| `level`        | `"L" \| "M"`                 | `"L"`              | Error correction level.                                       |
| `version`      | `number`                     | smallest ≥ 6       | QR version, 1 to 40.                                          |
| `seed`         | `number`                     | derived from input | Controls every random choice.                                 |

The result is `{ drawing, report }`. `report` describes what happened:

```ts
interface Report {
  bytes: number; // size of the encoded data
  maxBytes: number; // capacity of the chosen version and level
  version: number;
  mask: number;
  seed: number;
  fit: "bend" | "keep"; // the mode that was actually used
  bentRatio: number; // share of the text that had to move
  letterSize: number; // height of one em, in modules
  warnings: Warning[]; // "TEXT_TOO_SMALL" | "STROKES_TOO_DENSE" | "TOO_MUCH_BENDING"
}
```

Problems that cannot be fixed throw a `DrawQrError` with a `code`:
`DATA_TOO_LONG`, `MISSING_GLYPH`, `INVALID_OPTION`, `CONCEPT_INVALID`.
Quality problems are reported as warnings and never throw.

### `toSvg(drawing, colors?): string`

`colors` is `{ text, picture, module, background }`. Each value is a hex colour
such as `#17130a`; `background` may also be `"none"`. The symbol is always
surrounded by a quiet zone of four modules.

### `checkColors(colors): ColorCheck`

Returns the contrast ratio of each ink colour against the background.
The engine does not refuse low contrast; decide in your application.
A ratio under 4.5 scanned poorly in our tests, and 7 or more is recommended.

### `payload`

Helpers that build the strings scanners expect: `payload.url`, `tel`, `sms`,
`email`, `geo` and `wifi`. They take care of escaping.

## Extending

There are three extension points. Each exists because people need it today.

**Concept** decides how modules are drawn. It must cover the centre of every
module it is asked to ink and leave the centre of every light module empty.
The engine checks both rules and throws `CONCEPT_INVALID` if one is broken.

```ts
import type { Concept } from "drawqr";

export const dots: Concept = {
  name: "dots",
  draw({ size, needsInk, strokeWidth }) {
    const marks = [];
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size; x++)
        if (needsInk(x, y))
          marks.push({
            type: "stroke",
            width: strokeWidth,
            points: [
              [x + 0.5, y + 0.5],
              [x + 0.52, y + 0.5],
            ],
          });
    return marks;
  },
};
```

**StrokeSource** turns text into strokes. Implement it to support a stroke
dataset, a pen input, or a font pipeline of your own.

```ts
interface StrokeSource {
  read(text: string): Promise<{ lines: TextLine[]; missing: string[] }>;
}
```

**Picture** is data: a name and SVG path strings inside a 100 × 100 box.

See [CONTRIBUTING.md](./CONTRIBUTING.md) for how to add a concept to this
repository.

## Scanner compatibility

drawqr replaces the padding bytes that the QR standard fills with a fixed
pattern. Common decoders ignore those bytes, but a strict scanner may reject
the symbol.

- Tested with ZXing, jsQR and ZBar on generated images.
- OpenCV's detector does not read decorated symbols. Scanners built on it are
  out of scope.
- Phone cameras use their own decoders. Test on real devices.

## Packages

| Package                                | Purpose                                        |
| -------------------------------------- | ---------------------------------------------- |
| [`drawqr`](./packages/drawqr)          | The engine. No runtime dependencies.           |
| [`drawqr-strokes`](./packages/strokes) | Font file to strokes, for any script.          |
| [`drawqr-testkit`](./packages/testkit) | Decoders and image degradations used in tests. |

## Contributing

Bug reports, concepts and stroke sources are welcome. Start with
[CONTRIBUTING.md](./CONTRIBUTING.md). Coding agents should read
[AGENTS.md](./AGENTS.md).

## License

[MIT](./LICENSE)

QR Code is a registered trademark of DENSO WAVE INCORPORATED.
