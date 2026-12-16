/**
 * A complete example pattern: a nine-size, set-in-sleeve pullover worked in
 * the round to the underarms. Some cells are deliberately left broken so the
 * checks have something to show.
 */
import { createValue } from './factory.js';
import type { ChartRow, Pattern, Size, ValueDef } from './model.js';
import { FORMAT_VERSION } from './model.js';

const SIZE_LABELS = ['XS', 'S', 'M', 'L', '1X', '2X', '3X', '4X', '5X'];

function chartRow(
	key: string,
	label: string,
	sizes: Size[],
	values: number[],
	length = true
): ChartRow {
	return {
		id: `r_${key}`,
		key,
		label,
		length,
		values: Object.fromEntries(sizes.map((s, i) => [s.id, values[i] ?? null]))
	};
}

function v(def: Partial<ValueDef> & { key: string }): ValueDef {
	return createValue({ id: `v_${def.key}`, ...def });
}

export const HARBOR_TEXT = `{! Everything in braces is graded. Hover a value in the preview to see where it comes from. }
# Body
With the smaller needle, cast on {body_sts} sts. Join to work in the round without twisting and place a beginning-of-round marker.

**Rib round:** *K2, p2; rep from * to end.
Work in rib for {rib_rows} rounds.

Change to the larger needle. Next round: Knit {half_sts} sts, place side marker, knit to end.
Work in stockinette until the piece measures {body_length} from the cast-on edge.

# Divide for front and back
Next round: *Bind off {armhole_bo} sts, knit to {armhole_bo} sts before the side marker, bind off {armhole_bo} sts and remove the marker; rep from * once more. {back_sts} sts remain each for the front and back.
Place the front sts on hold and work the back sts back and forth.

## Back armhole
**Decrease row (RS):** K1, ssk, knit to the last 3 sts, k2tog, k1 — 2 sts decreased.
Work a decrease row every {armhole_dec.every | ord} row {armhole_dec.reps} times.
{#if armhole_dec.reps2 > 0}Then work a decrease row every {armhole_dec.every2 | ord} row {armhole_dec.reps2} times.
{/if}{shoulder_sts} sts remain.
Work even until the armhole measures {armhole}, ending after a WS row.

**Shoulders:** Knit {shoulder_each} sts and place them on hold, bind off {neck_sts} sts for the back neck, knit to end. Place the remaining {shoulder_each} sts on hold.

## Front
Return the front sts to the needle and work the armhole as for the back until the armhole measures {armhole_to_neck}, ending after a WS row.
**Neck:** Knit {front_neck_split} sts, bind off {front_neck_bo} sts, knit to end. Working each side separately, decrease 1 st at the neck edge every RS row {neck_dec_reps} times. {shoulder_each} sts remain for each shoulder.
Work even until the front matches the back. Join the shoulders with a three-needle bind-off.

# Sleeves
With the smaller needle, cast on {cuff_sts} sts. Join in the round and work in 2×2 rib for 2½ in.
Change to the larger needle and knit 1 round.
**Increase round:** K1, m1L, knit to the last st, m1R, k1 — 2 sts increased.
Work an increase round every {sleeve_inc.every | ord} round {sleeve_inc.reps} times.
{#if sleeve_inc.reps2 > 0}Then work an increase round every {sleeve_inc.every2 | ord} round {sleeve_inc.reps2} times.
{/if}{upper_arm_sts} sts. Work even until the sleeve measures {sleeve_length} from the cast-on edge.

## Cap
Bind off {armhole_bo} sts at the beginning of the next 2 rows. {cap_start_sts} sts remain.
Decrease 1 st at each end of every {cap_dec.every | ord} row {cap_dec.reps} times.
{#if cap_dec.reps2 > 0}Then decrease at each end of every {cap_dec.every2 | ord} row {cap_dec.reps2} times.
{/if}Bind off the remaining {cap_top_sts} sts.

# Finishing
Set in the sleeves. With the smaller needle, pick up {neckband_sts} sts around the neck and work 2×2 rib for 1 in. Bind off loosely in pattern.
{#sizes 3X..5X}Work 4 short rows across the back neck before the neckband for extra rise.
{/sizes}Weave in ends and block to the schematic measurements.
`;

/** The Harbor Pullover example, with stable ids (useful in tests and demos). */
export function harborPullover(now = new Date('2026-01-01T00:00:00Z')): Pattern {
	const sizes: Size[] = SIZE_LABELS.map((label) => ({ id: `s_${label.toLowerCase()}`, label }));
	const ts = now.toISOString();
	const chart = [
		chartRow('bust', 'Bust', sizes, [30, 34, 38, 42, 46, 50, 54, 58, 62]),
		chartRow('ease', 'Ease at bust', sizes, [4.5, 4, 4.5, 4.5, 4.5, 5, 5, 5.5, 6]),
		chartRow('body_length', 'Hem to underarm', sizes, [14, 14.5, 14.5, 15, 15, 15.5, 15.5, 16, 16]),
		chartRow('armhole', 'Armhole depth', sizes, [6.5, 7, 7.5, 7.75, 8.25, 8.75, 9.25, 9.75, 10.25]),
		chartRow('cross_back', 'Cross back', sizes, [13.5, 14, 15, 15.5, 16, 16.5, 17, 17.5, 18]),
		chartRow('upper_arm', 'Upper arm', sizes, [9.75, 10.25, 11, 12, 13.5, 15.5, 17, 18.5, 19.5]),
		chartRow('wrist', 'Wrist', sizes, [5.75, 6, 6.25, 6.5, 7, 7.5, 8, 8.5, 9]),
		chartRow(
			'sleeve_length',
			'Underarm to cuff',
			sizes,
			[16.5, 17, 17, 17.5, 17.5, 18, 18, 18.5, 18.5]
		)
	];

	const values: ValueDef[] = [
		// Body
		v({
			key: 'body_sts',
			label: 'Body cast-on',
			group: 'Body',
			formula: 'even((bust + ease) * sts_per_in)',
			repeat: { multiple: 4, plus: 0 },
			finished: { label: 'Chest', factor: 1 },
			note: '2×2 rib in the round needs a multiple of 4.'
		}),
		v({
			key: 'rib_rows',
			label: 'Hem rib rounds',
			group: 'Body',
			kind: 'rows',
			formula: '2.5 * rows_per_in'
		}),
		v({
			key: 'half_sts',
			label: 'Front / back',
			group: 'Body',
			formula: 'body_sts / 2',
			rounding: 'down'
		}),
		v({
			key: 'shoulder_sts',
			label: 'Across shoulders',
			group: 'Armholes',
			formula: 'even((cross_back + 1) * sts_per_in)',
			finished: { label: 'Shoulder width', factor: 1 }
		}),
		v({
			key: 'armhole_bo',
			label: 'Underarm bind-off',
			group: 'Armholes',
			formula: 'max(2, (half_sts - shoulder_sts) / 2 * 0.5)'
		}),
		v({
			key: 'back_sts',
			label: 'After bind-off',
			group: 'Armholes',
			formula: 'half_sts - 2 * armhole_bo'
		}),
		v({
			key: 'armhole_rows',
			label: 'Armhole shaping rows',
			group: 'Armholes',
			kind: 'rows',
			formula: 'armhole * 0.6 * rows_per_in',
			rounding: 'down'
		}),
		v({
			key: 'armhole_dec',
			label: 'Armhole decreases',
			group: 'Armholes',
			kind: 'shaping',
			shaping: {
				from: 'back_sts',
				to: 'shoulder_sts',
				over: 'armhole_rows',
				perRow: 2,
				minEvery: 2,
				step: 2,
				order: 'frequent-first'
			}
		}),
		v({
			key: 'neck_sts',
			label: 'Back neck',
			group: 'Neck',
			formula: 'even(cross_back * 0.42 * sts_per_in)',
			finished: { label: 'Neck width', factor: 1 }
		}),
		v({
			key: 'shoulder_each',
			label: 'Each shoulder',
			group: 'Neck',
			formula: '(shoulder_sts - neck_sts) / 2'
		}),
		v({
			key: 'neck_dec_reps',
			label: 'Front neck decreases',
			group: 'Neck',
			kind: 'count',
			formula: 'round(neck_sts * 0.2)'
		}),
		v({
			key: 'front_neck_bo',
			label: 'Front neck bind-off',
			group: 'Neck',
			formula: 'neck_sts - 2 * neck_dec_reps'
		}),
		v({
			key: 'front_neck_split',
			label: 'Before neck bind-off',
			group: 'Neck',
			formula: 'shoulder_each + neck_dec_reps'
		}),
		v({
			key: 'armhole_to_neck',
			label: 'Armhole at neck split',
			group: 'Neck',
			kind: 'length',
			formula: 'armhole - 2.5'
		}),
		v({
			key: 'neckband_sts',
			label: 'Neckband pick-up',
			group: 'Neck',
			formula: 'roundTo((neck_sts * 2 + 2.5 * 2 * rows_per_in * 0.75) * 0.9, 4)',
			repeat: { multiple: 4, plus: 0 }
		}),
		// Sleeves
		v({
			key: 'cuff_sts',
			label: 'Cuff cast-on',
			group: 'Sleeves',
			formula: 'roundTo((wrist + 2) * sts_per_in, 4)',
			repeat: { multiple: 4, plus: 0 },
			finished: { label: 'Cuff', factor: 1 }
		}),
		v({
			key: 'upper_arm_sts',
			label: 'Upper arm',
			group: 'Sleeves',
			formula: 'even((upper_arm + 2) * sts_per_in)',
			finished: { label: 'Upper arm', factor: 1 }
		}),
		v({
			key: 'sleeve_rows',
			label: 'Rounds for increases',
			group: 'Sleeves',
			kind: 'rows',
			formula: '(sleeve_length - 2.5 - 1.5) * rows_per_in',
			rounding: 'down'
		}),
		v({
			key: 'sleeve_inc',
			label: 'Sleeve increases',
			group: 'Sleeves',
			kind: 'shaping',
			shaping: {
				from: 'cuff_sts',
				to: 'upper_arm_sts',
				over: 'sleeve_rows',
				perRow: 2,
				minEvery: 4,
				step: 1,
				order: 'spaced-first'
			}
		}),
		v({
			key: 'cap_start_sts',
			label: 'Cap after bind-off',
			group: 'Sleeve cap',
			formula: 'upper_arm_sts - 2 * armhole_bo'
		}),
		v({
			key: 'cap_top_sts',
			label: 'Cap top',
			group: 'Sleeve cap',
			formula: 'even(upper_arm_sts * 0.34)'
		}),
		v({
			key: 'cap_rows',
			label: 'Cap rows',
			group: 'Sleeve cap',
			kind: 'rows',
			formula: '(armhole - 1.5) * rows_per_in',
			rounding: 'down'
		}),
		v({
			key: 'cap_dec',
			label: 'Cap decreases',
			group: 'Sleeve cap',
			kind: 'shaping',
			shaping: {
				from: 'cap_start_sts',
				to: 'cap_top_sts',
				over: 'cap_rows',
				perRow: 2,
				minEvery: 2,
				step: 2,
				order: 'frequent-first'
			}
		})
	];

	return {
		format: 'stitchgrade',
		version: FORMAT_VERSION,
		id: 'p_harbor',
		title: 'Harbor Pullover',
		designer: 'Stitchgrade example',
		description:
			'A classic set-in-sleeve pullover, worked in the round to the underarms, then back and forth. Nine sizes, 34–68 in finished chest.',
		units: 'in',
		createdAt: ts,
		updatedAt: ts,
		rev: 1,
		deletedAt: null,
		sizes,
		chart,
		gauge: { stitches: 20, rows: 28, over: 4, stitch: 'stockinette', needle: 'US 7 (4.5 mm)' },
		yarn: {
			name: 'Worsted-weight wool',
			skeinLength: 220,
			lengthUnit: 'yd',
			skeinWeight: 100,
			swatch: { width: 6, height: 6, weight: 16 },
			allowance: 10
		},
		values,
		schematic: {
			garment: 'pullover',
			dims: {
				chest: 'body_sts.finished',
				bodyLength: 'body_length',
				armholeDepth: 'armhole',
				shoulderWidth: 'shoulder_sts.finished',
				neckWidth: 'neck_sts.finished',
				neckDepth: '2.5',
				upperArm: 'upper_arm_sts.finished',
				cuff: 'cuff_sts.finished',
				sleeveLength: 'sleeve_length',
				capHeight: 'cap_rows / rows_per_in'
			}
		},
		text: HARBOR_TEXT,
		overrides: {},
		comments: [
			{
				id: 'c_example',
				target: { valueId: 'v_body_sts', sizeId: 's_s' },
				author: 'Tech editor',
				body: 'Size S breaks the 2×2 rib. Can we go to 192 and keep the ease?',
				createdAt: ts,
				updatedAt: ts,
				resolved: false,
				parent: null
			}
		],
		formatting: { groupSize: 4, collapseEqual: true, fractions: 'quarter', paper: 'letter' }
	};
}
