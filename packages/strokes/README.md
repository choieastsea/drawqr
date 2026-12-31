# drawqr-strokes

Turns font files into strokes for [drawqr](../../README.md).

```sh
npm install drawqr drawqr-strokes
```

```ts
import { fontStrokes } from "drawqr-strokes";

const strokes = fontStrokes(await (await fetch("/fonts/MyFont.ttf")).arrayBuffer());
// Pass it to createQr({ text, strokes, ... }).
```

Text is shaped with [HarfBuzz](https://github.com/harfbuzz/harfbuzzjs), so
scripts that need reordering or joining come out right. Each glyph is then
reduced to the centre lines of its outline.

- Works the same in Node and in the browser; pass the bytes of a TrueType or
  OpenType file. For a collection (`.ttc`), choose a face with `faceIndex`.
- Line weight and brush texture are lost. Handwriting and other thin fonts
  work best; heavy fonts can lose small details, so look at the result.
- Characters the font lacks are listed in `missing`, and `createQr` then
  throws `MISSING_GLYPH`. Emoji are reported this way.
- Lines that mix left-to-right and right-to-left text are not reordered.
- No font is included. Check the licence of the fonts you ship.

## License

MIT
