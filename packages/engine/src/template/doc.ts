/**
 * Turns rendered template segments into simple document blocks (headings,
 * paragraphs, list items) for previews and PDF export. The markup is a tiny
 * subset of Markdown: `#`, `##`, `###`, `- item`, `1. item`, `**bold**`.
 * Line breaks inside a paragraph are kept, because pattern rows are
 * usually written one per line.
 */
import type { Segment } from './template.js';

export interface Run {
	text: string;
	bold: boolean;
	/** present when the run is a graded value */
	value: { src: string; valueId: string | null; flagged: boolean; error: string | null } | null;
}

export type BlockType = 'h1' | 'h2' | 'h3' | 'p' | 'li' | 'ol';

export interface Block {
	type: BlockType;
	/** list number for `ol` items */
	marker: string;
	/** one array of runs per line */
	lines: Run[][];
}

function splitLines(segs: Segment[]): Run[][] {
	const lines: Run[][] = [[]];
	for (const s of segs) {
		const parts = s.text.split('\n');
		parts.forEach((part, i) => {
			if (i > 0) lines.push([]);
			if (!part) return;
			lines[lines.length - 1]!.push({
				text: part,
				bold: false,
				value:
					s.type === 'value'
						? { src: s.src, valueId: s.valueId, flagged: s.flagged, error: s.error }
						: null
			});
		});
	}
	return lines;
}

function lineText(line: Run[]) {
	return line.map((r) => r.text).join('');
}

/** Remove `n` leading characters from a line of runs. */
function dropPrefix(line: Run[], n: number): Run[] {
	const out: Run[] = [];
	let left = n;
	for (const r of line) {
		if (left <= 0) out.push(r);
		else if (r.text.length <= left) left -= r.text.length;
		else {
			out.push({ ...r, text: r.text.slice(left) });
			left = 0;
		}
	}
	return out;
}

/** Split `**bold**` markers inside text runs. */
function applyBold(line: Run[]): Run[] {
	let bold = false;
	const out: Run[] = [];
	for (const r of line) {
		if (r.value) {
			out.push({ ...r, bold });
			continue;
		}
		const pieces = r.text.split('**');
		pieces.forEach((p, i) => {
			if (i > 0) bold = !bold;
			if (p) out.push({ text: p, bold, value: null });
		});
	}
	return out;
}

export function segmentsToBlocks(segs: Segment[]): Block[] {
	const blocks: Block[] = [];
	let para: Block | null = null;
	for (const raw of splitLines(segs)) {
		const text = lineText(raw);
		if (!text.trim()) {
			para = null;
			continue;
		}
		const heading = /^(#{1,3})\s+/.exec(text);
		if (heading) {
			const level = heading[1]!.length as 1 | 2 | 3;
			blocks.push({
				type: `h${level}`,
				marker: '',
				lines: [applyBold(dropPrefix(raw, heading[0].length))]
			});
			para = null;
			continue;
		}
		const bullet = /^\s*[-*]\s+/.exec(text);
		if (bullet) {
			blocks.push({
				type: 'li',
				marker: '•',
				lines: [applyBold(dropPrefix(raw, bullet[0].length))]
			});
			para = null;
			continue;
		}
		const ordered = /^\s*(\d+)[.)]\s+/.exec(text);
		if (ordered) {
			blocks.push({
				type: 'ol',
				marker: `${ordered[1]}.`,
				lines: [applyBold(dropPrefix(raw, ordered[0].length))]
			});
			para = null;
			continue;
		}
		if (!para) {
			para = { type: 'p', marker: '', lines: [] };
			blocks.push(para);
		}
		para.lines.push(applyBold(raw));
	}
	return blocks;
}

/** Plain text of a block line. */
export function runsText(runs: Run[]): string {
	return runs.map((r) => r.text).join('');
}
