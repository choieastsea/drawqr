# drawqr.js

> Draw scannable QR codes with words in any language.

[![drawqr on npm](https://img.shields.io/npm/v/drawqr?label=drawqr)](https://www.npmjs.com/package/drawqr)
[![drawqr-strokes on npm](https://img.shields.io/npm/v/drawqr-strokes?label=drawqr-strokes)](https://www.npmjs.com/package/drawqr-strokes)

drawqr turns a link and a short phrase into a QR symbol whose modules are drawn
as handwriting, doodles and bars instead of squares. It runs entirely in your
process, in Node or in the browser, and returns SVG.

> [!WARNING]
> Pre-release. The API can change in any 0.x version, and the output has been
> checked against software decoders only. Scan the result with a real phone
> before you print it.

- [Examples](#examples)
- [How it works](#how-it-works)
- [Features](#features)
- [Install](#install)
- [Quick start](#quick-start)
- [Data size and error correction](#data-size-and-error-correction)
- [API](#api)
- [Extending](#extending)
- [Scanner compatibility](#scanner-compatibility)
- [Packages](#packages)
- [Contributing](#contributing)
- [License](#license)

## Examples

Each symbol below is the unmodified output of the call under it, and each was
read back by both test decoders under every test condition.

<table>
<tr>
<th width="33%">English</th>
<th width="33%">Korean</th>
<th width="33%">Japanese</th>
</tr>
<tr>
<td><img src="./docs/examples/english.svg" alt="A symbol with the words Hello world in red handwriting and a blue heart" width="100%"></td>
<td><img src="./docs/examples/korean.svg" alt="A symbol drawn with bars, with three lines of green Korean handwriting" width="100%"></td>
<td><img src="./docs/examples/japanese.svg" alt="A symbol with a Japanese greeting in purple and two stars" width="100%"></td>
</tr>
<tr>
<td valign="top">

```ts
createQr({
  data: payload.url("https://example.com"),
  text: "Hello\nworld",
  strokes: fontStrokes(indieFlower),
  concept: concepts.doodle,
  pictures: [pictures.heart],
  seed: 7,
});
```

</td>
<td valign="top">

```ts
createQr({
  data: payload.url("https://example.com"),
  text: "안녕!\n만나서\n반가워",
  strokes: fontStrokes(nanumPen),
  concept: concepts.bars,
  seed: 3,
});
```

</td>
<td valign="top">

```ts
createQr({
  data: payload.wifi({
    ssid: "cafe",
    password: "welcome123",
  }),
  text: "ようこそ",
  strokes: fontStrokes(yomogi),
  concept: concepts.doodle,
  fit: "keep",
  pictures: [pictures.star],
  pictureCount: 2,
  seed: 11,
});
```

</td>
</tr>
<tr>
<td valign="top">

```ts
toSvg(drawing, {
  text: "#b01a16",
  picture: "#1a56b0",
  module: "#17130a",
});
```

</td>
<td valign="top">

```ts
toSvg(drawing, {
  text: "#0b5d3b",
});
```

</td>
<td valign="top">

```ts
toSvg(drawing, {
  text: "#3a2a8c",
  picture: "#9a3412",
  module: "#111827",
});
```

</td>
</tr>
</table>

The fonts are Indie Flower, Nanum Pen Script and Yomogi, all under the SIL
Open Font License. `indieFlower`, `nanumPen` and `yomogi` stand for the bytes
of each font file.

## How it works

A QR symbol holds more bits than your data needs. The standard fills the rest
with a fixed padding pattern that scanners read and throw away. drawqr chooses
those bits instead.

1. **Encode.** Your data takes the first part of the symbol. Everything after
   it is free.
2. **Lay out.** The words become strokes and are placed on the module grid,
   with pictures in the space that is left.
3. **Fit.** The free bits are solved so that modules under a stroke come out
   dark and the modules around it come out light. This is why short data
   gives cleaner words: more bits are free.
4. **Resolve.** Some modules cannot be changed, because they carry your data.
   Where a stroke meets a light one, the stroke bends around its centre
   (`fit: "bend"`) or a small dot is cut out of it (`fit: "keep"`).
5. **Draw and check.** The concept draws the remaining dark modules as
   doodles or bars. Then every module centre is sampled and compared with the
   QR matrix, so the result is a valid symbol and does not lean on error
   correction.

## Features

- **Words inside the symbol.** Text is converted to strokes and laid over the
  modules. Padding bits are chosen so the modules agree with the strokes.
- **Any script.** The engine only sees strokes, so it does not care which
  language produced them. `drawqr-strokes` shapes text with HarfBuzz.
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
can leave it out if you bring your own stroke data. Both are ES modules and
need Node.js 22 or a current browser.

## Quick start

```ts
import { createQr, toSvg, concepts, payload, pictures } from "drawqr";
import { fontStrokes } from "drawqr-strokes";

const font = await fetch("/fonts/NanumPenScript-Regular.ttf").then((r) => r.arrayBuffer());

const { drawing, report } = await createQr({
  data: payload.url("https://example.com"),
  text: "안녕!\n만나서\n반가워",
  strokes: fontStrokes(font),
  concept: concepts.doodle,
  pictures: [pictures.heart],
  seed: 7,
});

const svg = toSvg(drawing, { text: "#b01a16", picture: "#1a56b0", module: "#17130a" });
```

Changing colours does not need a new layout. Call `toSvg` again with the same
`drawing`.

To try it in a browser, clone the repository and run `npm install` and
`npm run example`.

## Data size and error correction

The engine draws by choosing the padding that follows your data, so the less
data a symbol holds, the more of it can be steered. Aim for 40 bytes or fewer.
A symbol close to its capacity still scans, but the modules around the
letters can no longer be cleared.

Data is stored in byte mode. The version is the smallest one from 6 upward
that holds the data, unless you set `version`.

| Version | Modules per side | Bytes at `L` | Bytes at `M` |
| ------- | ---------------- | ------------ | ------------ |
| 6       | 41               | 134          | 106          |
| 10      | 57               | 271          | 213          |
| 15      | 77               | 520          | 412          |
| 20      | 97               | 858          | 666          |
| 40      | 177              | 2953         | 2331         |

Levels `Q` and `H` are not offered. They give more of the symbol to error
correction, which the drawing never relies on, and leave fewer padding bits
to steer.

## API

### `createQr(input): Promise<QrResult>`

| Option         | Type                         | Default            | Meaning                                                       |
| -------------- | ---------------------------- | ------------------ | ------------------------------------------------------------- |
| `data`         | `string \| Uint8Array`       | required           | What the symbol encodes. Strings are stored as UTF-8.         |
| `text`         | `string`                     | none               | The visible words. Lines are separated with `\n`.             |
| `strokes`      | `StrokeSource`               | none               | How `text` becomes strokes. Required when `text` is set.      |
| `ink`          | `Ink`                        | none               | Strokes drawn exactly where you put them. See below.          |
| `concept`      | `Concept`                    | `concepts.doodle`  | How modules not covered by text or pictures are drawn.        |
| `fit`          | `"bend" \| "keep" \| "auto"` | `"auto"`           | Bend strokes around light modules, or keep them and cut dots. |
| `pictures`     | `Picture[]`                  | `[]`               | Filled shapes placed among the modules.                       |
| `pictureCount` | `number`                     | `pictures.length`  | How many pictures to place, cycling through `pictures`.       |
| `strokeWidth`  | `number`                     | `0.6`              | Line width in modules, from 0.4 to 0.6.                       |
| `level`        | `"L" \| "M"`                 | `"L"`              | Error correction level.                                       |
| `version`      | `number`                     | smallest ≥ 6       | QR version, 1 to 40.                                          |
| `seed`         | `number`                     | derived from input | Controls every random choice.                                 |

The result is `{ drawing, report }`. `drawing` is plain data without colours.
`report` describes what happened:

```ts
interface Report {
  bytes: number; // size of the encoded data
  maxBytes: number; // capacity of the chosen version and level
  version: number;
  level: "L" | "M";
  mask: number;
  seed: number; // pass it back to reproduce the drawing
  fit: "bend" | "keep"; // the mode that was actually used
  bentRatio: number; // share of the text that had to move visibly
  letterSize: number; // height of one em, in modules
  pictures: number; // pictures that found a place
  warnings: Warning[]; // "TEXT_TOO_SMALL" | "STROKES_TOO_DENSE" | "TOO_MUCH_BENDING"
}
```

Problems that cannot be fixed throw a `DrawQrError` with a `code`:
`DATA_TOO_LONG`, `MISSING_GLYPH` (with the characters in `error.missing`),
`INVALID_OPTION`, `CONCEPT_INVALID`. Quality problems are reported as warnings
and never throw.

#### `ink`: strokes you place yourself

Use `ink` for pen input, a logo, or several pieces of text in different
places. Unlike `text`, it is never moved or resized to fit.

```ts
const { drawing } = await createQr({
  data: payload.url("https://example.com"),
  ink: {
    size: 41, // side of the sheet the points were measured on
    strokes: [
      {
        points: [
          [12, 20],
          [20, 26],
          [29, 15],
        ],
        width: 1,
        group: "red",
      },
      { points: [[20, 32]], width: 1, group: "blue" }, // one point is a dot
    ],
  },
});
const svg = toSvg(drawing, { groups: { red: "#a81a16", blue: "#1a4fa3" } });
```

The sheet covers the symbol without its quiet zone and is scaled to it, so the
same strokes work however long the data is. Lines up to 0.6 modules wide follow
`fit`. Wider ones keep their exact path and get a small hole where a light
module lies under them. A stroke that leaves the symbol or covers one of the four
corner patterns is refused with `INVALID_OPTION`; move, shrink or cut it
before you call. The small pattern near the bottom right corner sits 4 to 9
modules from both edges, so it moves towards the corner as the symbol grows.

### `toSvg(drawing, colors?): string`

`colors` is `{ text, picture, module, background, groups }`. `groups` maps the
group names used in `ink` to colours; ink without one takes the `text` colour.
Each value is a hex colour
such as `#17130a`; `background` may also be `"none"`. The symbol is always
surrounded by a quiet zone of four modules. Only numbers and validated colours
are written into the markup, so the result is safe to insert into a page.

### `checkColors(colors?): ColorCheck`

Returns the contrast ratio of each ink colour against the background, the
`lowest` of them, and whether the inks are `darkOnLight`. The engine does not
refuse faint colours; decide in your application. Below 4.5 scanners struggle,
and 7 or more is recommended.

### `verify(drawing): Mismatch[]`

Samples a drawing at every module centre and lists the modules that disagree
with its matrix. `createQr` already runs it; it is exported for concept
authors and for drawings you build yourself.

### `payload`

Helpers that build the strings scanners expect: `payload.url`, `tel`, `sms`,
`email`, `geo` and `wifi`. They validate their input and take care of
escaping. Anyone who scans a Wi-Fi symbol can read the password.

### `fontStrokes(font, options?): StrokeSource` (from `drawqr-strokes`)

Takes the bytes of a TrueType or OpenType file. Text is shaped with HarfBuzz
and each glyph is reduced to the centre lines of its outline, so line weight
and brush texture are lost and handwriting fonts work best. Heavy fonts can
lose small details; look at the result. Lines that mix left-to-right and
right-to-left text are not reordered, and emoji are reported as missing.

## Extending

There are three extension points. Each exists because people need it today.

**Concept** decides how modules are drawn. It must cover the centre of every
module that needs ink and keep ink off the centre of every light module, and
it must stay inside the symbol. The engine checks all of it and throws
`CONCEPT_INVALID` otherwise.

Draw lines `strokeWidth` wide. Draw a mark that covers a single module on its
own `dotWidth` wide: it is larger, because a small lone dot is the first thing
a blurred photo loses.

```ts
import type { Concept, Mark } from "drawqr";

export const dots: Concept = {
  name: "dots",
  draw({ size, dotWidth, needsInk }) {
    const marks: Mark[] = [];
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        // A stroke with one point is a dot, because line caps are round.
        if (needsInk(x, y))
          marks.push({ type: "stroke", width: dotWidth, points: [[x + 0.5, y + 0.5]] });
      }
    }
    return marks;
  },
};
```

**StrokeSource** turns text into strokes: lines of polylines in em units, with
the baseline at `y = 0` and `y` growing downward. Implement it to support a
stroke dataset, pen input, or a font pipeline of your own.

```ts
interface StrokeSource {
  read(text: string): Promise<{ lines: { strokes: Point[][] }[]; missing: string[] }>;
}
```

**Picture** is data: a name and SVG path strings inside a 100 × 100 box.
`pictures.heart` and `pictures.star` are built in.

See [CONTRIBUTING.md](./CONTRIBUTING.md) for how to add a concept to this
repository.

## Scanner compatibility

drawqr replaces the padding bytes that the QR standard fills with a fixed
pattern. Common decoders ignore those bytes, but a strict scanner may reject
the symbol.

- The test suite renders symbols and reads them back with jsQR and ZXing
  (zxing-cpp), clean and after shrinking, blurring, darkening, tilting and
  rotating.
- OpenCV's detector is reported not to read decorated symbols. Scanners built
  on it are out of scope.
- Coloured ink narrows the margin, because a blurred mark in a lighter
  colour is closer to the background. The test suite includes a run with
  dark green text and off-black modules. Keep every ink dark, and test the
  exact symbol when it will be shown small or printed.
- Phone cameras use their own decoders, which this project has not been
  tested with yet. Test on real devices.

## Packages

| Package                                | Purpose                                         |
| -------------------------------------- | ----------------------------------------------- |
| [`drawqr`](./packages/drawqr)          | The engine. No runtime dependencies.            |
| [`drawqr-strokes`](./packages/strokes) | Font file to strokes, for any script.           |
| [`drawqr-testkit`](./packages/testkit) | Decoders and image degradations. Not published. |
| [`examples/web`](./examples/web)       | A page that uses the two public packages.       |

## Contributing

Bug reports, concepts and stroke sources are welcome. Start with
[CONTRIBUTING.md](./CONTRIBUTING.md). Coding agents should read
[AGENTS.md](./AGENTS.md).

## License

[MIT](./LICENSE). The test fixture fonts are under the SIL Open
Font License:
[Indie Flower](./packages/strokes/test/fixtures/IndieFlower-OFL.txt) and
[Nanum Pen Script](./packages/strokes/test/fixtures/NanumPenScript-OFL.txt).

QR Code is a registered trademark of DENSO WAVE INCORPORATED.
