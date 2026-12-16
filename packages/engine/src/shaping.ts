/**
 * Shaping-rate arithmetic: spread N shaping rows over R available rows using at
 * most two intervals ("dec every 6th row 4 times, then every 7th row 8 times").
 */

export interface ShapingPlan {
	direction: 'inc' | 'dec' | 'none';
	/** total shaping rows */
	times: number;
	/** stitches changed on each shaping row */
	perRow: number;
	/** stitch change that is actually achieved: times × perRow */
	change: number;
	/** first interval (rows between shaping rows) and how many times it is worked */
	every: number;
	reps: number;
	/** second interval (0 when one interval suffices) */
	every2: number;
	reps2: number;
	/** rows available */
	rows: number;
	/** rows consumed by shaping */
	rowsUsed: number;
	/** rows left to work even after the last shaping row */
	remaining: number;
	/** true when the shaping cannot fit in the rows available */
	impossible: boolean;
	/** true when |to − from| is not a multiple of perRow */
	uneven: boolean;
	/** most shaping rows that fit in the rows available */
	maxTimes: number;
	/** fewest rows that would fit all shaping rows */
	rowsNeeded: number;
}

export interface PlanOptions {
	perRow: number;
	minEvery: number;
	step: number;
	order: 'frequent-first' | 'spaced-first';
}

export function planShaping(from: number, to: number, rows: number, o: PlanOptions): ShapingPlan {
	const perRow = Math.max(1, Math.round(o.perRow));
	const step = Math.max(1, Math.round(o.step));
	// The smallest interval allowed, rounded up to a whole number of steps.
	const minSteps = Math.max(1, Math.ceil(Math.max(1, o.minEvery) / step));
	const diff = Math.round(to) - Math.round(from);
	const direction = diff > 0 ? 'inc' : diff < 0 ? 'dec' : 'none';
	const uneven = Math.abs(diff) % perRow !== 0;
	const times = Math.floor(Math.abs(diff) / perRow);
	const R = Math.max(0, Math.floor(rows));
	const slots = Math.floor(R / step);
	const maxTimes = Math.floor(slots / minSteps);
	const rowsNeeded = times * minSteps * step;

	const empty = {
		direction,
		times,
		perRow,
		change: times * perRow,
		rows: R,
		uneven,
		maxTimes,
		rowsNeeded
	} as const;

	if (times === 0) {
		return {
			...empty,
			every: 0,
			reps: 0,
			every2: 0,
			reps2: 0,
			rowsUsed: 0,
			remaining: R,
			impossible: false
		};
	}

	const base = Math.floor(slots / times);
	if (base < minSteps) {
		// Not enough rows: report the tightest legal rhythm for reference.
		const every = minSteps * step;
		return {
			...empty,
			every,
			reps: times,
			every2: 0,
			reps2: 0,
			rowsUsed: every * times,
			remaining: R - every * times,
			impossible: true
		};
	}

	const extra = slots - base * times; // shaping rows that get one extra step
	const short = { every: base * step, reps: times - extra };
	const long = { every: (base + 1) * step, reps: extra };
	let first = short;
	let second = long;
	if (o.order === 'spaced-first') [first, second] = [long, short];
	if (first.reps === 0) [first, second] = [second, { every: 0, reps: 0 }];
	if (second.reps === 0) second = { every: 0, reps: 0 };
	const rowsUsed = first.every * first.reps + second.every * second.reps;

	return {
		...empty,
		every: first.every,
		reps: first.reps,
		every2: second.every,
		reps2: second.reps,
		rowsUsed,
		remaining: R - rowsUsed,
		impossible: false
	};
}

/** Plain-English summary, e.g. "dec 2 sts every 6th row 4 times, then every 7th row 8 times". */
export function describePlan(p: ShapingPlan, rowWord = 'row'): string {
	if (p.times === 0) return 'no shaping';
	const verb = p.direction === 'inc' ? 'inc' : 'dec';
	const sts = `${p.perRow} st${p.perRow === 1 ? '' : 's'}`;
	const first = `every ${ordinal(p.every)} ${rowWord} ${timesWord(p.reps)}`;
	const second =
		p.reps2 > 0 ? `, then every ${ordinal(p.every2)} ${rowWord} ${timesWord(p.reps2)}` : '';
	return `${verb} ${sts} ${first}${second}`;
}

function timesWord(n: number): string {
	return n === 1 ? 'once' : `${n} times`;
}

export function ordinal(n: number): string {
	const abs = Math.abs(n);
	const mod100 = abs % 100;
	if (mod100 >= 11 && mod100 <= 13) return `${n}th`;
	switch (abs % 10) {
		case 1:
			return `${n}st`;
		case 2:
			return `${n}nd`;
		case 3:
			return `${n}rd`;
		default:
			return `${n}th`;
	}
}
