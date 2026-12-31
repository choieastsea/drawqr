# drawqr-testkit

Tools the drawqr tests use to check that symbols scan. Not published.

- `rasterise(svg, width)` renders SVG to a bitmap with resvg.
- `blur`, `darken` and `rotate` imitate a poor photo.
- `decoders` holds jsQR and ZXing (zxing-cpp); they fail on different images.
- `scan(svg)` shows a symbol to every decoder under every condition.

`test/scan.test.ts` prints the decode rate per condition. Read those numbers
when you change how anything is drawn; a passing test is the minimum.
