import {
	formatLengthNumber,
	formatPlain,
	type Cell,
	type Pattern,
	type ValueDef,
	type ValueKind
} from '@stitchgrade/engine';

export const KIND_LABELS: Record<ValueKind, string> = {
	stitches: 'Stitches',
	rows: 'Rows / rounds',
	count: 'Count',
	length: 'Length',
	number: 'Number',
	shaping: 'Shaping'
};

export const KIND_SHORT: Record<ValueKind, string> = {
	stitches: 'sts',
	rows: 'rows',
	count: '#',
	length: 'len',
	number: 'num',
	shaping: 'shape'
};

/** What a grid cell shows: the main number and an optional second line. */
export function cellText(
	def: ValueDef,
	cell: Cell | undefined,
	p: Pattern,
	showFinished: boolean
): { main: string; sub: string | null } {
	if (!cell || cell.value === null) return { main: '—', sub: null };
	if (cell.shaping) {
		const s = cell.shaping;
		if (s.times === 0) return { main: '0', sub: 'none' };
		const every = s.reps2 ? `${s.every}/${s.every2}` : `${s.every}`;
		return { main: `${s.times}×`, sub: s.impossible ? `needs ${s.rowsNeeded}r` : `every ${every}` };
	}
	const main =
		def.kind === 'length'
			? formatLengthNumber(cell.value, p.units, p.formatting.fractions)
			: def.kind === 'number'
				? formatPlain(cell.value)
				: String(cell.value);
	const sub =
		showFinished && cell.finished !== null
			? `${formatLengthNumber(cell.finished, p.units, p.formatting.fractions)} ${p.units}`
			: null;
	return { main, sub };
}

export function valueUnit(def: ValueDef, n: number, units: string): string {
	switch (def.kind) {
		case 'stitches':
			return n === 1 ? 'st' : 'sts';
		case 'rows':
			return n === 1 ? 'row' : 'rows';
		case 'length':
			return units;
		case 'shaping':
			return n === 1 ? 'shaping row' : 'shaping rows';
		default:
			return '';
	}
}
