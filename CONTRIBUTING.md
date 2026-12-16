# Contributing to Stitchgrade

Thanks for helping make grading less painful for designers. Bug reports with a
pattern file attached (strip anything private first) are especially welcome.

## Setup

You need Node.js 22+ and pnpm 10 (`corepack enable` gives you the right one).

```bash
pnpm install
```

```bash
pnpm dev
```

## Before you open a pull request

```bash
pnpm lint && pnpm check && pnpm test
```

```bash
pnpm test:e2e
```

- **Engine changes** (`packages/engine`) need unit tests; coverage must stay above
  the thresholds in `packages/engine/vitest.config.ts`.
- **App changes** (`apps/web`) should keep `svelte-check` free of warnings and come
  with a Playwright test when they change a workflow.
- Run `pnpm format` to apply Prettier.

## Conventions

- Commit messages follow [Conventional Commits](https://www.conventionalcommits.org/):
  `feat(engine): …`, `fix(web): …`, `docs: …`, `ci: …`, `chore: …`.
- Add a line under `## [Unreleased]` in [CHANGELOG.md](CHANGELOG.md) for anything a
  user would notice.
- Text in the app is plain and knitter-friendly: "stitches", "rows", "finished size".

## Releasing (maintainers)

1. `pnpm version:set X.Y.Z`
2. Move the `Unreleased` notes into a new `## [X.Y.Z] - YYYY-MM-DD` section of the
   changelog and update the links at the bottom.
3. Commit (`chore(release): vX.Y.Z`), tag (`git tag -a vX.Y.Z -m "Stitchgrade X.Y.Z"`)
   and push both. The release workflow does the rest.

## License

By contributing you agree that your contributions to `packages/engine` are licensed
under MIT, and contributions elsewhere under AGPL-3.0, as described in the README.
