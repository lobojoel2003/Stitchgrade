<p align="center">
  <img src="docs/images/banner.svg" alt="Stitchgrade — write a knitting pattern once, grade it across every size" width="760">
</p>

<p align="center">
  <a href="https://github.com/lobojoel2003/Stitchgrade/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/lobojoel2003/Stitchgrade/actions/workflows/ci.yml/badge.svg"></a>
  <a href="https://github.com/lobojoel2003/Stitchgrade/actions/workflows/codeql.yml"><img alt="CodeQL" src="https://github.com/lobojoel2003/Stitchgrade/actions/workflows/codeql.yml/badge.svg"></a>
  <a href="https://github.com/lobojoel2003/Stitchgrade/releases/latest"><img alt="Latest release" src="https://img.shields.io/github/v/release/lobojoel2003/Stitchgrade?label=release&color=b4472f"></a>
  <a href="LICENSE"><img alt="App: AGPL-3.0" src="https://img.shields.io/badge/app-AGPL--3.0-2b2420"></a>
  <a href="packages/engine/LICENSE"><img alt="Engine: MIT" src="https://img.shields.io/badge/engine-MIT-3f7d5a"></a>
</p>

**Stitchgrade grades a knitting pattern across every size.** A designer writes the
pattern once with named values — `Cast on {body_sts} stitches` — and Stitchgrade
works out every number for every size from the size chart, ease, gauge and stitch
repeats. It flags the cells that break a stitch repeat or need an impossible
shaping rate, suggests the nearest number that works and shows how much the
finished size moves. Schematics redraw live, yardage is estimated per size from
your swatch, and export gives either the classic `96 (104, 112, 120)` format or
one clean PDF per size. Tech editors can comment on individual cells.

![The grading grid: every value for every size, with a flagged cell open in the inspector](docs/images/grade.png)

## Contents

- [Why](#why)
- [Features](#features)
- [Get started](#get-started)
- [How grading works](#how-grading-works)
- [The template language](#the-template-language)
- [Exporting](#exporting)
- [Tech editing and sync](#tech-editing-and-sync)
- [Command line](#command-line)
- [Using the engine in code](#using-the-engine-in-code)
- [Development](#development)
- [Versions, builds and releases](#versions-builds-and-releases)
- [License](#license)

## Why

An independent designer writes a sweater pattern in eight or more sizes, and every
number in it — _cast on 96 (104, 112, 120) stitches_ — comes from a size chart, ease,
gauge and stitch repeats. Rounding has to respect the repeat, and shaping rates have
to fit the rows available. Designers build their own grading spreadsheets, and the
errors that slip through reach thousands of knitters.

The need is real: Ravelry's database holds nearly 1.2 million patterns; 87,106 were
added in 2022, and 3,486 designers published a debut pattern that year
([Ravelry](https://blog.ravelry.com/2022-community-stats)). A designer's list of
[free tools for pattern design](https://clare-mountain-lphc.squarespace.com/blog/tools-knitting-pattern-design)
uses Google Sheets for grading, and none of the seven tools on it is built for
grading. [Garment Designer](https://www.capterra.com/p/156370/Garment-Designer/reviews/)
($199) drafts shapes but does not include pattern grading;
[KnitsThatFit](https://apps.apple.com/app/apple-store/id1051125077) makes one custom
sweater for one knitter, not a graded pattern for sale; on GitHub,
[knit-programming](https://github.com/ad-gray/knit-programming) grades a single
pattern in R Markdown and [knitscape](https://github.com/knitscape/knitscape)
designs stitch charts, not sizes.

Stitchgrade is the grading spreadsheet, the checker and the typesetter in one place.

## Features

|                                                                                                                                                                                                                                     |                                                                                                                                                                                                                                          |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **A grid of every number.** Each named value for each size, grouped by section. Cells that break a stitch repeat, can't split a stitch change evenly, or need more rows than the piece has turn red. Arrow keys move between cells. | **Suggestions that show their cost.** The nearest workable number in both directions, with how much the finished measurement moves (`Chest +0.4 in → 38½ in`). Apply one, or apply them all. A flag caused by an upstream value says so. |
| **Shaping that fits.** Spread increases or decreases over the rows available with at most two intervals (`every 6th row 4 times, then every 7th row 8 times`), right-side-only shaping and a minimum spacing.                       | **Write once.** A small template language: `{body_sts}`, any formula, filters such as `                                                                                                                                                  | ord`or` | cm`, and `{#sizes 3X..5X}`or`{#if bust > 50}` blocks — with live syntax highlighting and a per-size preview. |
| **Live schematics.** The selected size drawn in ink over a nest of every other size, with finished measurements. Download as SVG.                                                                                                   | **Yardage per size** from a weighed swatch, in yards, metres, grams and skeins.                                                                                                                                                          |
| **Classic or per-size export.** `96 (104, 112, 120) [128, 136, 144, 152]`, or one clean PDF per size with only that size's numbers, its schematic and yardage.                                                                      | **Tech-edit in place.** Comments live on individual cells. Send the pattern file to your editor and merge their comments back in.                                                                                                        |

<table>
  <tr>
    <td width="50%"><img src="docs/images/shaping.png" alt="An impossible sleeve shaping rate with two ways to fix it"></td>
    <td width="50%"><img src="docs/images/write.png" alt="The template editor with a live preview for all sizes"></td>
  </tr>
  <tr>
    <td><sub>An impossible shaping rate: 26 increases need 104 rows but only 101 are available. Narrow the upper arm by 0.4 in, or add 3 rows.</sub></td>
    <td><sub>Write the pattern once; the preview fills in every size. Flagged numbers are underlined, and clicking one jumps to the cell.</sub></td>
  </tr>
  <tr>
    <td><img src="docs/images/schematic.png" alt="Live schematic with every size nested"></td>
    <td><img src="docs/images/export.png" alt="Export as classic text or one PDF per size"></td>
  </tr>
  <tr>
    <td><sub>The schematic redraws as you type, with finished measurements and yardage for every size.</sub></td>
    <td><sub>Classic all-sizes text and PDF, or one clean PDF per size, zipped.</sub></td>
  </tr>
  <tr>
    <td><img src="docs/images/size-chart.png" alt="Size chart, gauge, yarn and formatting"></td>
    <td><img src="docs/images/pdf-size-l.png" alt="The first page of a per-size PDF"></td>
  </tr>
  <tr>
    <td><sub>Size chart (paste straight from a spreadsheet), gauge, swatch and formatting.</sub></td>
    <td><sub>A per-size PDF: finished measurements, schematic, and only that size's numbers.</sub></td>
  </tr>
</table>

It also comes in dark mode.

<img src="docs/images/grade-dark.png" alt="The grading grid in dark mode" width="100%">

## Get started

**In the browser.** Stitchgrade is a static web app; patterns are stored in your
browser and never leave it unless you export them or turn on sync. It is published
from `main` to GitHub Pages at **https://lobojoel2003.github.io/Stitchgrade/**, and
each [release](https://github.com/lobojoel2003/Stitchgrade/releases/latest) includes
`stitchgrade-web-vX.Y.Z.zip`, which you can unzip and serve from any static host.

The app opens with **Harbor Pullover**, a nine-size example with five deliberate
problems to fix. Click a red cell to see why it's flagged and what would work.

**Locally.** You need Node.js 22+ and pnpm 10.

```bash
git clone https://github.com/lobojoel2003/Stitchgrade.git
```

```bash
cd Stitchgrade && pnpm install && pnpm dev
```

Then open http://localhost:5173.

## How grading works

A pattern has **sizes**, a **size chart** (a row per measurement: bust, ease, upper
arm, … one number per size), a **gauge**, and **values**. A value is a named number
worked out for every size by a formula:

```text
body_sts      = even((bust + ease) * sts_per_in)      must fit a 4-st repeat; finished "Chest"
sleeve_rows   = (sleeve_length - 4) * rows_per_in      rounded down
sleeve_inc    = shaping from cuff_sts to upper_arm_sts over sleeve_rows, 2 sts per row, at most every 4 rows
```

Each value has a **kind** (stitches, rows, count, length, number or shaping) and a
**rounding** rule (nearest, up, down, nearest even, nearest odd, none). Formulas can
use size chart rows, other values, and these built-in names:

| Name                                                                                                                                | Meaning                                            |
| ----------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------- |
| `sts_per_in`, `rows_per_in`, `sts_per_cm`, `rows_per_cm`, `sts_per_unit`, `rows_per_unit`                                           | gauge per inch, per cm, or per pattern unit        |
| `gauge_sts`, `gauge_rows`, `gauge_over`                                                                                             | the gauge square as written                        |
| `size_index`, `size_count`                                                                                                          | which size this is (from 0) and how many there are |
| `value.finished`                                                                                                                    | finished measurement of a stitch or row count      |
| `shaping.times`, `.every`, `.reps`, `.every2`, `.reps2`, `.rows`, `.rows_used`, `.remaining`, `.per_row`, `.change`, `.from`, `.to` | parts of a shaping plan                            |

Functions: `round(x, step?)`, `floor`, `ceil`, `roundTo(x, multiple, plus?)`,
`roundUpTo`, `roundDownTo`, `even`, `odd`, `min`, `max`, `abs`, `sqrt`,
`clamp(x, lo, hi)`, `if(cond, a, b)`, and `pick(a, b, c, …)` for one value per size.
Operators: `+ - * / % ^`, comparisons, `&&`, `||`, `!` and `cond ? a : b`.

### Checks

| Check              | Flags a cell when…                                                                   | Suggests                                                               |
| ------------------ | ------------------------------------------------------------------------------------ | ---------------------------------------------------------------------- |
| **Stitch repeat**  | the count isn't `multiple × k + plus` (e.g. a multiple of 8 + 2)                     | the nearest count above and below, with the finished-size change       |
| **Whole numbers**  | a stitch, row or count value isn't a whole number                                    | rounding down or up                                                    |
| **Minimum**        | the value is below its minimum                                                       | the minimum                                                            |
| **Uneven shaping** | the stitch change isn't a multiple of the stitches per shaping row                   | the nearest reachable end count that also fits its own repeat          |
| **Shaping rate**   | the shaping rows need more rows than are available at the fastest allowed spacing    | the nearest end count that fits, or the extra rows (and length) needed |
| **Formulas**       | a formula has an unknown name, a syntax error, divides by zero, or depends on itself | —                                                                      |

Suggestions are applied as **per-size overrides**, shown in the grid in italics; the
formula's own result is kept so you can revert. Overrides flow downstream, so fixing
`body_sts` also fixes the armhole shaping that depends on it.

## The template language

| Write                                       | You get                                                    |
| ------------------------------------------- | ---------------------------------------------------------- |
| `Cast on {body_sts} sts.`                   | Cast on 172 (190, 212, 232, 252) [276, 296, 318, 340] sts. |
| `Work until piece measures {body_length}.`  | lengths print with their unit: 14 (14½, …) in              |
| `every {sleeve_inc.every \| ord} round`     | every 10th (9th, 7th, …) round                             |
| `Place marker after {body_sts / 2} sts.`    | any formula                                                |
| `{#sizes 3X..5X}Work 4 short rows.{/sizes}` | Sizes 3X, 4X and 5X only: Work 4 short rows.               |
| `{#if bust > 50}…{:else}…{/if}`             | text chosen per size                                       |
| `{size}`                                    | XS (S, M, …)                                               |
| `{! a note to yourself }`                   | nothing — never exported                                   |
| `{{` and `}}`                               | literal braces                                             |

Filters: `len` (with unit), `num` (without unit), `in`, `cm`, `int`, `ord`, `abs`,
`fixed:N`, `plain`. Lines starting `#`, `##` or `###` are headings, `- ` and `1. `
start list items, and `**bold**` is bold — all of which carry into the PDF. When
every size has the same value, a single number is printed (configurable), and sizes
after the first can be grouped `(…) […] {…}` every N sizes.

## Exporting

- **Classic, all sizes** — Markdown text, copy to clipboard, or a typeset PDF.
- **One PDF per size** — individually or all of them in a zip. Each has the size,
  gauge, yarn and yardage, finished measurements in two columns, that size's
  schematic and the instructions with only that size's numbers in bold.
- **Pattern file** — `.stitchgrade.json`, the whole pattern including comments.
- **Schematic** — SVG of any size, alone or over the graded nest.

## Tech editing and sync

Click any cell and leave a comment; cells with comments get a corner marker and the
open ones are listed in the overview. To work with a tech editor, download the
pattern file from **Export**, send it over, and when it comes back use **Import
comments** — the newest content wins and both sets of comments are kept.

For live sharing between browsers, run the optional, dependency-free
[sync server](apps/sync-server) (`STITCHGRADE_TOKEN=… node server.js`, or Docker)
and enter its URL under **Settings → Sync**.

## Command line

The engine ships a `stitchgrade` command. Install it from a release:

```bash
npm install -g ./stitchgrade-engine-1.0.0.tgz
```

```text
stitchgrade check  pattern.stitchgrade.json     list flagged cells and fixes; exit 1 on errors (CI-friendly)
stitchgrade grid   pattern.stitchgrade.json     every value for every size (--json available)
stitchgrade render pattern.stitchgrade.json     classic text, or one size with --size L
stitchgrade schematic pattern.stitchgrade.json --size L -o l.svg
stitchgrade yardage pattern.stitchgrade.json    yards, metres, grams, skeins per size
stitchgrade example > harbor.stitchgrade.json   the example pattern
```

```text
$ stitchgrade check harbor.stitchgrade.json
ERROR  body_sts [S]: 190 breaks the 4-st repeat (needs a multiple of 4)
         → body_sts = 192 sts — Chest +0.4 in
         → body_sts = 188 sts — Chest −0.4 in
…
ERROR  sleeve_inc [5X]: 26 shaping rows need at least 104 rows, but only 101 are available
         → upper_arm_sts = 106 sts — Upper arm −0.4 in (25 shaping rows fit in 101 rows at the fastest allowed rate)
         → sleeve_rows = 104 rows — Length +0.43 in (or keep 108 sts and work 3 more rows)

5 errors, 0 warnings in Harbor Pullover
```

## Using the engine in code

`@stitchgrade/engine` is a dependency-free TypeScript library (MIT) that runs in
the browser and in Node. See [packages/engine](packages/engine/README.md).

```ts
import { harborPullover, gradePattern, buildDocument, documentToText } from '@stitchgrade/engine';

const grade = gradePattern(harborPullover());
grade.counts; // { errors: 5, warnings: 0, flaggedCells: 5 }
grade.cells['v_body_sts']['s_s'].issues[0].suggestions[0]; // { value: 192, finishedDelta: 0.4, … }
documentToText(buildDocument(grade, 's_m')); // size M, every number filled in
```

## Development

```text
packages/engine     grading engine, template language, schematics, yardage, CLI (TypeScript, MIT)
apps/web            the app (SvelteKit 3, Svelte 5, pdf-lib) — static build, hash routing (AGPL-3.0)
apps/sync-server    optional sync server (Node, no dependencies) (AGPL-3.0)
scripts             versioning, release notes and release packaging
docs                screenshots and the example pattern file
```

| Command         | What it does                                                   |
| --------------- | -------------------------------------------------------------- |
| `pnpm dev`      | engine in watch mode + the app at http://localhost:5173        |
| `pnpm build`    | build the engine and the static app (`apps/web/build`)         |
| `pnpm lint`     | Prettier + ESLint everywhere                                   |
| `pnpm check`    | TypeScript and svelte-check                                    |
| `pnpm test`     | unit tests (engine coverage ≥ 90 %), web and sync-server tests |
| `pnpm test:e2e` | Playwright end-to-end tests against a production build         |

See [CONTRIBUTING.md](CONTRIBUTING.md) for conventions.

## Versions, builds and releases

- **One version** for the whole repository ([SemVer](https://semver.org/)), kept in
  every `package.json` and checked in CI with `pnpm version:check`.
- **Build numbers** come from the CI run number. The app shows
  `v1.0.0 · build 42 · 1a2b3c4` in its footer and under **Settings → About**, and
  every release contains a `BUILD_INFO.json`.
- **Changes** are recorded in [CHANGELOG.md](CHANGELOG.md).
- **Releases** are cut by tagging (or by publishing a release for the tag on GitHub): `pnpm version:set 1.1.0`, add a `## [1.1.0]`
  section to the changelog, commit, then `git tag -a v1.1.0 -m "Stitchgrade 1.1.0"`
  and push the tag. The release workflow checks the tag matches every version, runs
  the full test suite, and publishes a GitHub release with the web app, the engine
  and CLI package, the sync server, the example pattern and `SHA256SUMS.txt`.

| Workflow                                 | When                        | What                                                                                                                                                        |
| ---------------------------------------- | --------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [CI](.github/workflows/ci.yml)           | every push and pull request | versions, lint, types, unit tests with coverage, the CLI on the example, the engine on Node 22 and 24, Playwright end-to-end tests, packaged build artifact |
| [Deploy](.github/workflows/deploy.yml)   | push to `main`              | builds and publishes the app to GitHub Pages (enable once under **Settings → Pages → Source: GitHub Actions**)                                              |
| [Release](.github/workflows/release.yml) | tag `v*.*.*`                | tests, packages and publishes a GitHub release; publishes the engine to npm when an `NPM_TOKEN` secret exists                                               |
| [CodeQL](.github/workflows/codeql.yml)   | push, pull request, weekly  | security analysis                                                                                                                                           |

## License

The Stitchgrade app and sync server are free software under the
[GNU Affero General Public License v3.0](LICENSE). The grading engine in
[`packages/engine`](packages/engine) is available under the [MIT License](packages/engine/LICENSE),
so you can build your own tools on it.

Patterns you write with Stitchgrade are yours.
