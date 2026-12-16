# Changelog

All notable changes to Stitchgrade are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses
[Semantic Versioning](https://semver.org/). Every package in the repository
shares one version; each CI run also stamps a build number.

## [Unreleased]

### Fixed

- Releases published from the GitHub website now get the "Stitchgrade vX.Y.Z" title.
- Dependabot no longer fails on the deliberate TypeScript 6.0 and Node 22 type holds.

### Changed

- End-to-end tests run on Playwright 1.66.

## [1.0.0] - 2026-12-16

The first release: write a knitting pattern once and grade it across every size.

### Added

- **Grading engine** (`@stitchgrade/engine`, MIT): a safe formula language with
  knitting-friendly helpers (`roundTo`, `even`, `odd`, `pick`, …), dependency
  ordering, per-size overrides and cycle detection.
- **Checks** for cells that break a stitch repeat (including edge stitches),
  shaping that cannot split evenly, shaping rates that do not fit the rows
  available, non-whole stitch counts and minimums.
- **Suggestions** with the nearest workable number in each direction and how much
  the finished measurement moves; shaping problems offer a narrower count or the
  extra rows needed. Flags caused by an upstream value say so.
- **Shaping planner** that spreads increases or decreases over the rows with at
  most two intervals, right-side-only shaping and a minimum spacing.
- **Template language**: `{value}`, any formula, filters (`len`, `num`, `in`,
  `cm`, `int`, `ord`, `abs`, `fixed`, `plain`), `{#sizes …}` and `{#if …}`
  blocks with `{:else}`, notes and escapes.
- **Exports**: classic parentheses text with configurable bracket grouping, and
  one clean PDF per size (or a zip of all of them) with finished measurements,
  schematic, gauge, yarn and yardage.
- **Live schematic** for a set-in or drop-shoulder pullover, drawn for the selected
  size over a nest of every other size; downloadable as SVG.
- **Yardage** per size from a weighed swatch, in yards, metres, grams and skeins.
- **Web app** (SvelteKit, AGPL-3.0): size-by-value grid with keyboard navigation,
  cell inspector, value editor with live results, highlighted template editor
  with a per-size preview, size chart with spreadsheet paste, undo/redo, and
  local storage.
- **Tech-edit comments** on individual cells, with resolve/reopen and merging of
  comments when a pattern file comes back from an editor.
- **Optional sync** with a small self-hosted server (`apps/sync-server`).
- **Command-line tool** `stitchgrade` with `check`, `grid`, `render`,
  `schematic`, `yardage` and `example`; `check` exits non-zero on errors.
- Version, build number and commit shown in the app footer and Settings.
- CI (lint, types, unit and end-to-end tests, Node compatibility, CodeQL), GitHub
  Pages deployment and tagged releases with checksummed artifacts.

[Unreleased]: https://github.com/lobojoel2003/Stitchgrade/compare/v1.0.0...HEAD
[1.0.0]: https://github.com/lobojoel2003/Stitchgrade/releases/tag/v1.0.0
