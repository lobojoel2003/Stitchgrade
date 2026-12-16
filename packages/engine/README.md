# @stitchgrade/engine

The grading engine behind [Stitchgrade](https://github.com/lobojoel2003/Stitchgrade):
grade a knitting pattern across every size, check stitch repeats and shaping rates,
suggest the nearest workable numbers, render the pattern in the classic
`96 (104, 112, 120)` style or for a single size, draw schematics and estimate
yardage. Dependency-free TypeScript that runs in browsers and Node 22+. MIT licensed.

## Install

From a [Stitchgrade release](https://github.com/lobojoel2003/Stitchgrade/releases):

```bash
npm install ./stitchgrade-engine-1.0.0.tgz
```

## Grade a pattern

```ts
import {
  harborPullover,
  gradePattern,
  flaggedCells,
  buildDocument,
  documentToText,
  buildSchematic,
  schematicSvg,
  estimateYardage
} from '@stitchgrade/engine';

const pattern = harborPullover(); // or parsePatternJson(fileText)
const grade = gradePattern(pattern);

for (const cell of flaggedCells(grade)) {
  const issue = cell.issues[0];
  console.log(cell.key, cell.sizeId, issue.message);
  for (const s of issue.suggestions)
    console.log('  try', s.key, s.label, s.finishedLabel, s.finishedDelta);
}

console.log(documentToText(buildDocument(grade))); // all sizes, classic style
console.log(documentToText(buildDocument(grade, 's_m'))); // size M only
const svg = schematicSvg(buildSchematic(grade, 's_m'));
const yardage = estimateYardage(grade); // [{ sizeId, yards, meters, grams, skeins }]
```

## Build a pattern

```ts
import { createPattern, createChartRow, createValue, gradePattern } from '@stitchgrade/engine';

const p = createPattern({ title: 'Ribbed hat', sizes: ['S', 'M', 'L'] });
p.chart = [createChartRow('head', 'Head circumference', p.sizes, [20, 21.5, 23])];
p.values = [
  createValue({
    key: 'cast_on',
    formula: '(head - 2) * sts_per_in',
    repeat: { multiple: 4, plus: 0 },
    finished: { label: 'Brim', factor: 1 }
  })
];
p.text = 'Cast on {cast_on} sts and work 2×2 rib for {head * 0.1 | len}.';
const grade = gradePattern(p);
```

## What's inside

| Module     | Exports                                                                                                 |
| ---------- | ------------------------------------------------------------------------------------------------------- |
| Model      | `Pattern`, `ValueDef`, `ChartRow`, `Size`, `Gauge`, `Yarn`, `Comment`, …                                |
| Factory    | `createPattern`, `createValue`, `createSize`, `createChartRow`, `createComment`, `newId`                |
| Files      | `normalizePattern`, `parsePatternJson`, `stringifyPattern`, `PatternFormatError`                        |
| Grading    | `gradePattern`, `flaggedCells`, `bestFixes`, `builtinNames`, `KEY_PATTERN`                              |
| Shaping    | `planShaping`, `describePlan`, `ordinal`                                                                |
| Formulas   | `parseExpression`, `evaluate`, `evaluateExpression`, `collectRefs`, `FUNCTIONS`, `roundToRepeat`        |
| Templates  | `parseTemplate`, `renderCombined`, `renderForSize`, `segmentsToText`, `segmentsToBlocks`, `unknownRefs` |
| Documents  | `buildDocument`, `documentToText`, `slugify`                                                            |
| Formatting | `formatLength`, `formatLengthNumber`, `formatDelta`, `joinSizes`, `formatYardage`                       |
| Schematics | `schematicDims`, `buildSchematic`, `schematicSvg`, `pathData`                                           |
| Yardage    | `estimateYardage`, `fabricArea`, `yarnPerArea`                                                          |
| Sync       | `mergePatterns`, `mergeComments`, `newer`                                                               |

The formula and template languages are documented in the
[main README](https://github.com/lobojoel2003/Stitchgrade#how-grading-works).

## CLI

Installing the package also installs `stitchgrade`:

```bash
stitchgrade check pattern.stitchgrade.json
```

`check` exits with status 1 when any cell is flagged, so it works as a CI gate for a
pattern repository. Run `stitchgrade --help` for `grid`, `render`, `schematic`,
`yardage` and `example`.

## License

MIT © Joel Stain Lobo and Stitchgrade contributors
