import { createChartRow, createPattern, createValue } from '../src/factory.js';
import type { Pattern, ValueDef } from '../src/model.js';

/** A small three-size pattern with a bust row and 5 sts/in gauge. */
export function tiny(
	values: (Partial<ValueDef> & { key: string })[] = [],
	bust = [36, 40, 44]
): Pattern {
	const p = createPattern({ title: 'Tiny', sizes: ['S', 'M', 'L'] });
	p.sizes = p.sizes.map((s) => ({ ...s, id: `s_${s.label.toLowerCase()}` }));
	p.chart = [createChartRow('bust', 'Bust', p.sizes, bust)];
	p.values = values.map((v) => createValue({ id: `v_${v.key}`, ...v }));
	return p;
}
