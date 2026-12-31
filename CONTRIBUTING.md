# Contributing to drawqr.js

Thanks for taking the time to contribute. This guide covers setup, the kinds
of change we are looking for, and what a pull request needs before it can be
merged.

## Ways to contribute

- **Report a symbol that does not scan.** Include the input (`data`, `text`,
  `concept`, `seed`, version of drawqr), the device and camera app, and the
  SVG if you can share it. These reports are the most valuable thing you can
  send.
- **Add a concept.** A new way of drawing modules. See below.
- **Add a stroke source.** Stroke data for a script that fonts handle badly.
- **Fix a bug or improve the docs.**

For anything larger than a bug fix, open an issue first so we can agree on the
approach before you write code.

## Reporting a bug

- One problem per issue.
- Give the smallest input that shows it: the object you passed to `createQr`,
  including `seed`, and the drawqr version. The engine is deterministic, so
  that is enough for us to reproduce the drawing.
- For a symbol that does not scan, add the device, the camera or scanner app,
  and how the symbol was shown (screen or print, and its size).

## Setup

You need Node.js 22 or newer.

```sh
git clone https://github.com/choieastsea/drawqr.git
cd drawqr
npm install
npm test
```

| Command             | What it does                    |
| ------------------- | ------------------------------- |
| `npm run typecheck` | Type-check every package        |
| `npm test`          | Run all tests                   |
| `npm run lint`      | Lint and check formatting       |
| `npm run format`    | Format the code                 |
| `npm run build`     | Build every package into `dist` |
| `npm run example`   | Run the example page locally    |

## How the code is organised

The engine is a pipeline of small stages, described in
[AGENTS.md](./AGENTS.md#pipeline). Two rules matter most:

1. Sampling a finished drawing at every module centre must reproduce the QR
   matrix. The `verify` stage enforces this and the tests rely on it.
2. The same input and seed must always produce the same SVG.

The core package, `packages/drawqr`, has no runtime dependencies. Please keep
it that way; fonts and decoders live in their own packages.

## Adding a concept

A concept is an object with a name and a `draw` function. It receives the grid
and returns strokes and filled areas, in module units.

1. Create `packages/drawqr/src/concepts/<name>.ts` and export it from
   `concepts/index.ts`.
2. Cover the centre of every module for which `needsInk(x, y)` is true, and
   keep ink away from the centre of every module for which `isDark(x, y)` is
   false. You do not draw finder or alignment patterns.
3. Use `rng` from the context for anything random. Do not call `Math.random`.
4. Add the concept to the property test in
   `packages/drawqr/test/concepts/concepts.test.ts`, which runs `verify` over
   many seeds.
5. Add it to the decode test in `packages/testkit/test/scan.test.ts`. A concept
   is accepted when every clean render decodes with both decoders and it reads
   at least as well as `doodle` under the blurred condition.

You can also publish a concept as your own package. Nothing in the engine
needs to change for that.

## Design principles

We would rather have a small engine than a flexible one.

- New options and extension points need a user who needs them now. "It might
  be useful" is not enough.
- Prefer a plain function over a class, and a concrete type over an interface,
  until there is a second case.
- Keep changes inside one stage when you can. If a change touches three
  stages, the design probably needs discussion first.

Before you propose a new option, check whether the problem can be solved with
a better default, with an option that already exists, or with a concept,
stroke source or picture outside the engine.

`packages/drawqr` takes no runtime dependency. For the other packages, a new
dependency needs a reason in the pull request: what it does that a few lines
of our own code would not, and how much it adds to the install.

Refactors that only change style are not accepted. A refactor is welcome when
it makes a fix or a feature simpler, as its own commit.

## AI assistance

You may use AI tools. Two things are required:

- Say in the pull request how you used them, for example "written mostly by
  an agent, reviewed by me" or "used to explain the fit stage only".
- Submit only what you understand and can explain. Issues, pull request
  descriptions and review replies are written in your own words.

Do not ask an agent to hunt the codebase for bugs to report. Report problems
you ran into while using drawqr.

## Commit messages

We use [Conventional Commits](https://www.conventionalcommits.org/) in English.

```
feat(concepts): add wave concept
fix(fit): keep terminator bits out of the free set
docs: explain the quiet zone
```

Scopes are listed in [AGENTS.md](./AGENTS.md#commits). Keep each commit to one
logical change, with its tests.

## Pull request checklist

- [ ] `npm run typecheck`, `npm test` and `npm run lint` pass.
- [ ] New behaviour has tests; changed behaviour has updated tests.
- [ ] Public API changes are reflected in `README.md`.
- [ ] No new runtime dependency in `packages/drawqr`.
- [ ] For changes to drawing: you scanned a few results with a phone.
- [ ] The description lists the commands you ran and what they printed, and
      discloses any AI assistance.

Keep a pull request to one thing. Split it if it does two.

## Borrowed code

Do not paste code from other QR art projects, even permissively licensed ones.
If an idea came from a paper or a project, link it in the pull request so it
can be credited.

## Conduct and security

Everyone taking part follows the [Code of Conduct](./CODE_OF_CONDUCT.md).
Report a security problem privately, as [SECURITY.md](./SECURITY.md) says,
not in an issue.

## License

By contributing, you agree that your contributions are licensed under the
[MIT License](./LICENSE).
