/**
 * @stitchgrade/engine — grade a knitting pattern across every size.
 *
 * ```ts
 * import { harborPullover, gradePattern, buildDocument, documentToText } from '@stitchgrade/engine';
 * const grade = gradePattern(harborPullover());
 * console.log(grade.counts);                          // { errors, warnings, flaggedCells }
 * console.log(documentToText(buildDocument(grade)));  // "Cast on 172 (190, 212, …) sts"
 * ```
 */
export * from './model.js';
export * from './factory.js';
export * from './normalize.js';
export * from './grade.js';
export * from './shaping.js';
export * from './format.js';
export * from './schematic.js';
export * from './yardage.js';
export * from './document.js';
export * from './merge.js';
export * from './examples.js';
export * from './template/template.js';
export * from './template/doc.js';
export {
	parseExpression,
	evaluate,
	evaluateExpression,
	collectRefs,
	ExpressionError,
	FUNCTIONS,
	FUNCTION_DOCS,
	roundToRepeat,
	bareRef,
	refRoot
} from './expr/expression.js';
export type { Node as ExpressionNode, Scope, EvalContext } from './expr/expression.js';
export { VERSION } from './version.js';
