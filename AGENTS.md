# AGENTS.md

Instructions for coding agents working in this repository. Humans should read
[README.md](./README.md) for usage and [CONTRIBUTING.md](./CONTRIBUTING.md) for
the contribution process. This file holds what an agent needs and a README
should not carry: commands, the map of the code, and the rules that must not
be broken.

## Commands

```sh
npm install          # once, at the repository root
npm run typecheck    # builds drawqr and drawqr-strokes, then tsc for every package
npm test             # vitest, all packages (the testkit scan takes about 45 s)
npm run test:unit    # the same without the scan; a few seconds, for use while editing
npm run lint         # biome check
npm run format       # biome check --write
npm run build        # emit dist/ for every package
npm run example      # dev server for examples/web
```

Run `npm run typecheck && npm test && npm run lint` before every commit; CI
(`.github/workflows/ci.yml`) runs the same three on Node 22 and 24. To run
one test file: `npx vitest run packages/drawqr/test/qr/qr.test.ts`. Tests import
sibling packages from source (see `vitest.config.ts`), so they need no build.

## Working method

- Read the stage you are changing and its tests before editing. Do not assume
  a function, option or constant exists; open the file.
- A bug fix comes with a test that fails without the fix.
- Run the narrowest test first (`npx vitest run <file>`), then the full set.
- State only what you ran. If a check was skipped or a result was not
  verified on a phone, say so in your report.
- Leave changes you did not make alone.

## Layout

```
packages/drawqr/src/     the engine (published as `drawqr`)
  qr/          encoding, Reed-Solomon, function patterns, module-to-bit map, masks
  geom/        points, shapes, ink index, seeded RNG
  fit/         GF(2) solver that picks padding bits to match a target
  text/        StrokeSource contract, layout, wishes, bending
  ink/         strokes the caller placed: scaling, checks, edge dots
  picture/     SVG path parsing, placement, wishes, built-in pictures
  concepts/    Concept contract and the built-in concepts: doodle, bars
  verify/      module-centre check of a finished drawing
  render/      SVG output, colour parsing and contrast
  payload/     helpers that build data strings
  createQr.ts  the pipeline; the only place stages meet
  patterns.ts  finder and alignment marks drawn by the engine
  drawing.ts   the Drawing data type
  index.ts     the public API; nothing else is exported
packages/strokes/        font file to strokes (published as `drawqr-strokes`)
packages/testkit/        rasteriser, degradations and decoders (private)
examples/web/            a Vite page that uses the public packages only
```

Dependencies point one way:

```
qr, geom  →  fit  →  text, ink, picture  →  concepts  →  verify, render  →  createQr  →  index.ts
```

A module never imports from a module to its right. `geom` and `qr` import
nothing from the rest of the engine. Stages do not call each other;
`createQr.ts` passes one stage's output to the next.

## Pipeline

`createQr` runs these stages in order. Each stage is a pure function of the
previous stage's output.

1. `planData` (`qr/`): data to codewords with the padding left open.
2. `StrokeSource.read`, `layoutText` (`text/`): the caller's source turns text
   into strokes in em units; layout scales and centres them on the grid.
   `placeInk` (`ink/`) scales the caller's own strokes and never moves them.
3. `placePictures` (`picture/`): pictures go where no function module, text or
   other picture is.
4. `wishForText`, `wishForPictures`: each writes the colour it wants per
   module, with a weight, into a `Target`.
5. `fit` (`fit/`): padding bits and the mask are chosen to grant the heaviest
   wishes first.
6. `bendText` (`text/`): strokes are routed around the centres of light
   modules the fit could not turn dark. In `keep` mode, and for ink wider than
   `MAX_STROKE_WIDTH`, they stay put. `fillEdges` (`ink/`) then completes the
   dark modules that ink covers only in part.
7. Gap cutting (`createQr.ts`): any ink still on a light centre gets a hole.
8. `Concept.draw`: the concept inks every dark module nothing else covers.
9. `verify`: every module centre is sampled against the matrix.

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
   Shapes carry a role (`text`, `picture`, `module`) and, for ink, the
   caller's group name.
6. **SVG output is safe to inject.** Every value interpolated into SVG is a
   number formatted by the engine or a colour that passed the strict parser.

## What scanning taught us

Passing `verify` means a clean render decodes. It does not mean a photo does.
Two findings are encoded in constants; do not change them without running
`packages/testkit`:

- A module must be asked to be dark when a stroke runs anywhere through it
  (`INK_REACH` in `text/wishes.ts`). Leaving grazed modules light put ink on
  their edge, and both decoders then failed every blurred image.
- Thin lines are fine, lone dots are not. A dot 0.6 modules wide fades under
  blur until jsQR reads it as light. With black ink the symbol still decoded,
  but only because error correction absorbed it: 6 to 9 of the 9 codewords a
  block can lose were already gone, and any lighter ink tipped it over. A
  mark that stands alone is drawn 0.8 wide (`DOT_WIDTH` in `createQr.ts`,
  passed to concepts as `dotWidth`), which brought that down to 2 or 3.
- A passing scan can hide a thin margin. The scan test therefore also runs
  with coloured ink and with Korean words, which fail first: Hangul packs
  more strokes into a letter than Latin does.

When you change how anything is drawn, look at the per-condition rates the
testkit scan prints, not only at whether it passes:
`npx vitest run packages/testkit/test/scan.test.ts --silent=false`.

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
- The one accepted cast is on an indexed read inside a loop that bounds the
  index (`points[i] as Point`): `noUncheckedIndexedAccess` cannot see the
  bound, and a runtime check there would be dead code. Do not use a type
  assertion anywhere else in `packages/drawqr`.
- Typed arrays for matrices and bit vectors.
- Comments explain why, never what. Public API has TSDoc.
- Biome formats and lints; do not hand-format. The rules beyond the
  recommended set are in `biome.json`: no unused imports or variables, no
  nested ternaries, no parameter reassignment, no `console` outside tests.

## Tests

- Every stage has unit tests in its package under `test/`, mirroring `src/`.
- `qr/` is checked against an independent encoder for every version and level.
- Anything that produces shapes is tested with `verify` over many seeds.
- A new concept needs two things: a row in the property test in
  `packages/drawqr/test/concepts/concepts.test.ts`, and a row in the decode
  test in `packages/testkit/test/scan.test.ts`.
- To look at output, build and render to a file; there is no snapshot of SVG
  in the tests on purpose, since any drawing change would rewrite it.
- Never weaken an assertion to make a test pass. Fix the cause or report it.

## Commits

- [Conventional Commits](https://www.conventionalcommits.org/), in English:
  `feat(qr): add version information bits`.
- Scopes: `qr`, `fit`, `text`, `picture`, `concepts`, `geom`, `verify`,
  `render`, `payload`, `api`, `strokes`, `testkit`, `examples`, `docs`, `repo`.
- One logical unit per commit. Tests travel with the code they cover.
- No `Co-authored-by` trailers and no tool attribution lines.

## Releases

Only the maintainer releases. `.github/workflows/release.yml` publishes both
packages when a tag `vX.Y.Z` is pushed, after the same checks as CI. It holds
no npm token; npm trusts that workflow file by name, so do not rename it.

1. Set the same version in `packages/drawqr` and `packages/strokes`, and the
   `drawqr` range in every `package.json` that depends on it. Commit as
   `chore(repo): release X.Y.Z`.
2. Tag that commit `vX.Y.Z` and push the tag. The workflow refuses a tag that
   differs from the package versions.

## Pull requests and issues

- Do not open, comment on or mark ready a pull request or an issue unless the
  person you work for has read the text and approved it.
- Pull request descriptions say how much of the change was written with AI
  assistance. See [CONTRIBUTING.md](./CONTRIBUTING.md#ai-assistance).
- This is a public repository. Keep private names, paths, URLs and
  credentials out of code, fixtures, commit messages and pull requests.

## Do not

- Do not copy code from other QR art projects. The engine is written from
  scratch; third-party projects are reading material only.
- Do not add a runtime dependency to `packages/drawqr`.
- Do not put fonts, decoders, or network calls in the engine. The only fonts
  in the repository are the two OFL test fixtures under `packages/strokes/test`
  (Latin and Korean). Do not add another without a script that needs it.
- Do not use "QR Code" in package or API names; it is a registered trademark.
- Do not publish, tag, or push without being asked.
