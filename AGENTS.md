# AGENTS.md

Instructions for coding agents working in this repository. Humans should read
[README.md](./README.md) for usage and [CONTRIBUTING.md](./CONTRIBUTING.md) for
the contribution process. This file holds what an agent needs and a README
should not carry: commands, the map of the code, and the rules that must not
be broken.

## Commands

```sh
npm install          # once, at the repository root
npm run typecheck    # tsc, all packages
npm test             # vitest, all packages
npm run lint         # biome check
npm run format       # biome format --write
npm run build        # emit dist/ for every package
```

Run `npm run typecheck && npm test && npm run lint` before every commit. To run
one test file: `npx vitest run packages/drawqr/test/qr/encode.test.ts`.

## Layout

```
packages/drawqr/src/     the engine (published as `drawqr`)
  qr/        encoding, Reed-Solomon, function patterns, module-to-bit map, masks
  fit/       GF(2) solver that picks padding bits to match a target
  text/      text layout, bending, dot cutting, text metrics
  picture/   SVG path parsing, picture placement
  concepts/  built-in concepts: doodle, bars
  geom/      points, polylines, polygons, ink index, seeded RNG
  verify/    module-centre check of a finished drawing
  render/    SVG output, colour parsing and contrast
  payload/   helpers that build data strings
  index.ts   the public API; nothing else is exported
packages/strokes/        font file to strokes (published as `drawqr-strokes`)
packages/testkit/        decoders and degradations, used by tests
examples/                pages that install the public packages only
```

Dependencies point one way:

```
qr, geom  →  fit  →  text, picture  →  concepts  →  verify, render  →  index.ts
```

A module never imports from a module to its right. `geom` and `qr` import
nothing from the rest of the engine.

## Pipeline

`createQr` runs these stages in order. Each stage is a pure function of the
previous stage's output.

1. `encode`: data to codewords, function patterns, and the module-to-bit map.
2. `strokes`: the caller's `StrokeSource` turns text into strokes in em units.
3. `layout`: strokes and pictures are placed on the grid; produces a target
   (wanted colour and weight) for each module.
4. `fit`: padding bits and the mask are chosen to match the target.
5. `settle`: remaining conflicts are resolved by bending strokes or cutting
   gaps.
6. `concept`: the concept draws every dark module that nothing else covers.
7. `verify`: the drawing is sampled at each module centre and compared with
   the matrix; the report is filled in.

## Invariants

These hold for every drawing the engine returns. A change that breaks one is
wrong even if all tests pass.

1. **Centres match the matrix.** Sampling the drawing at every module centre
   reproduces the QR matrix exactly. Output never depends on error correction.
2. **The engine owns function patterns.** Finder and alignment patterns and
   the quiet zone are drawn by the engine, never by a concept.
3. **Determinism.** Same input and seed give byte-identical SVG. Do not use
   `Math.random`, `Date`, locale-dependent formatting, or iteration over
   unordered collections. Randomness comes from `geom/rng.ts` only.
4. **The core is portable.** `packages/drawqr` has no runtime dependencies and
   uses no DOM, `fs`, or other platform API.
5. **Colour arrives last.** Nothing before `render/` knows about colour.
   Shapes carry a role (`text`, `picture`, `module`).
6. **SVG output is safe to inject.** Every value interpolated into SVG is a
   number formatted by the engine or a colour that passed the strict parser.

## Design rules

- **Extension points are fixed at three:** `Concept`, `StrokeSource`,
  `Picture`. Do not add an interface, option, hook or plugin mechanism unless
  a concrete user need requires it; say which need in the commit message.
- **No speculative abstraction.** Write the concrete code. Extract an interface
  only when a second implementation exists.
- **One reason to change per module.** If a function needs knowledge from two
  stages, the data it needs belongs in the earlier stage's output.
- **Classes hold state with invariants** (`BitMatrix`, `InkIndex`, `Rng`).
  Stateless transformations are plain functions. No class with only static
  members, no inheritance for code reuse.
- **Depend on interfaces at the three extension points only.** Inside the
  engine, import concrete modules.
- **Coordinates are in modules.** The origin is the top-left corner of the
  symbol without the quiet zone; the centre of module `(x, y)` is
  `(x + 0.5, y + 0.5)`. Stroke input is in em units with the baseline at
  `y = 0` and `y` growing downward.
- **Tunable numbers live in one place per stage** as named constants with a
  comment saying what they trade off.
- **Errors:** throw `DrawQrError` with a code for problems the caller can act
  on. Quality problems are warnings in the report. An invariant violation
  inside the engine is a plain `Error`: it is a bug.

## Code style

- TypeScript, `strict`, ES modules, named exports only.
- No `any`. No non-null assertions outside tests; narrow instead.
- Typed arrays for matrices and bit vectors.
- Comments explain why, never what. Public API has TSDoc.
- Biome formats and lints; do not hand-format.

## Tests

- Every stage has unit tests next to its package under `test/`.
- `qr/` is checked against an independent encoder for every version and level.
- Anything that produces shapes is tested with `verify` over many seeds.
- A new concept needs: the verify property test, and a decode test through
  `drawqr-testkit`.
- Never weaken an assertion to make a test pass. Fix the cause or report it.

## Commits

- [Conventional Commits](https://www.conventionalcommits.org/), in English:
  `feat(qr): add version information bits`.
- Scopes: `qr`, `fit`, `text`, `picture`, `concepts`, `geom`, `verify`,
  `render`, `payload`, `api`, `strokes`, `testkit`, `examples`, `docs`, `repo`.
- One logical unit per commit. Tests travel with the code they cover.
- No `Co-authored-by` trailers and no tool attribution lines.

## Do not

- Do not copy code from other QR art projects. The engine is written from
  scratch; third-party projects are reading material only.
- Do not add a runtime dependency to `packages/drawqr`.
- Do not put fonts, decoders, or network calls in the engine.
- Do not use "QR Code" in package or API names; it is a registered trademark.
- Do not publish, tag, or push without being asked.
