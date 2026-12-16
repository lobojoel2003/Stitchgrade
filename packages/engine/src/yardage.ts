/**
 * Yardage estimates from a weighed swatch: yarn per unit of fabric area,
 * times the fabric area of the garment for each size.
 */
import type { GradeResult } from './grade.js';
import type { Pattern } from './model.js';
import type { Dims } from './schematic.js';
import { schematicDims } from './schematic.js';

const YD_PER_M = 1 / 0.9144;

/** Approximate fabric area of a pullover, in square pattern units. */
export function fabricArea(d: Dims): number {
	const body = ((d.chest + d.hem) / 2) * d.bodyLength;
	const yoke = (d.chest / 2 + d.shoulderWidth) * d.armholeDepth;
	const neck = 0.6 * d.neckWidth * d.neckDepth;
	const sleeve = ((d.upperArm + d.cuff) / 2) * d.sleeveLength + 0.65 * d.upperArm * d.capHeight;
	return Math.max(0, body + yoke - neck + 2 * sleeve);
}

export interface YardageEstimate {
	sizeId: string;
	/** fabric area in square pattern units */
	area: number;
	grams: number;
	yards: number;
	meters: number;
	skeins: number;
}

/** Yarn length (in the skein's unit) per square pattern unit, from the swatch. */
export function yarnPerArea(p: Pattern): number {
	const { swatch, skeinLength, skeinWeight } = p.yarn;
	const area = swatch.width * swatch.height;
	if (!(area > 0) || !(skeinWeight > 0)) return 0;
	return ((swatch.weight / skeinWeight) * skeinLength) / area;
}

export function estimateYardage(grade: GradeResult): YardageEstimate[] {
	const p = grade.pattern;
	const { swatch, skeinLength, skeinWeight, lengthUnit, allowance } = p.yarn;
	const swatchArea = swatch.width * swatch.height;
	const perArea = yarnPerArea(p);
	const extra = 1 + Math.max(0, allowance) / 100;
	return p.sizes.map((s) => {
		const area = fabricArea(schematicDims(grade, s.id).dims);
		const length = area * perArea * extra;
		const grams = swatchArea > 0 ? (area * swatch.weight * extra) / swatchArea : 0;
		const yards = lengthUnit === 'yd' ? length : length * YD_PER_M;
		const meters = lengthUnit === 'm' ? length : length / YD_PER_M;
		const skeins = skeinLength > 0 && skeinWeight > 0 ? Math.ceil(length / skeinLength - 1e-9) : 0;
		return { sizeId: s.id, area, grams, yards, meters, skeins };
	});
}
