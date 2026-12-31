# drawqr

> Draw scannable QR codes with words in any language.

The engine of drawqr.js: it encodes your data, lays words
and pictures over the modules, chooses the padding bits that suit them, and
returns a drawing you can render as SVG. No runtime dependencies, no DOM.

```sh
npm install drawqr drawqr-strokes
```

```ts
import { createQr, toSvg, concepts, payload } from "drawqr";
import { fontStrokes } from "drawqr-strokes";

const { drawing, report } = await createQr({
  data: payload.url("https://example.com"),
  text: "Hello\nworld",
  strokes: fontStrokes(fontBytes),
  concept: concepts.doodle,
});
const svg = toSvg(drawing, { text: "#b01a16" });
```

The full documentation, including the API reference and how to write a
concept, is in the
[repository README](https://github.com/choieastsea/drawqr#readme).

Pre-release: the API can change in any 0.x version. Scan the result with a
real phone before you print it.

## License

MIT. QR Code is a registered trademark of DENSO WAVE INCORPORATED.
