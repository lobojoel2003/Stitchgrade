/**
 * PDF export: one clean document per size, or the classic all-sizes
 * pattern. Built with pdf-lib and the standard PDF fonts, so files are small
 * and need nothing from the network.
 */
import {
	buildDocument,
	buildSchematic,
	pathData,
	slugify,
	type GradeResult,
	type PatternDocument,
	type Run
} from '@stitchgrade/engine';
import { degrees, PDFDocument, rgb, StandardFonts, type PDFFont, type PDFPage } from 'pdf-lib';
import { build } from './build';

const INK = rgb(0.17, 0.14, 0.13);
const MUTED = rgb(0.48, 0.42, 0.38);
const ACCENT = rgb(0.706, 0.278, 0.184);
const GHOST = rgb(0.79, 0.72, 0.65);
const RULE = rgb(0.9, 0.86, 0.81);
const TINT = rgb(0.985, 0.955, 0.94);

const PAPER = { letter: [612, 792], a4: [595.28, 841.89] } as const;

interface Fonts {
	sans: PDFFont;
	sansBold: PDFFont;
	serif: PDFFont;
	serifBold: PDFFont;
	serifItalic: PDFFont;
}

const REPLACE: Record<string, string> = {
	'⅛': ' 1/8',
	'⅜': ' 3/8',
	'⅝': ' 5/8',
	'⅞': ' 7/8',
	'⅓': ' 1/3',
	'⅔': ' 2/3',
	'−': '-',
	'→': '->',
	'←': '<-',
	'≤': '<=',
	'≥': '>=',
	'×': 'x',
	'№': 'No.',
	'\t': '    '
};

/** Make text encodable in the standard (WinAnsi) fonts. */
function makeSafe(font: PDFFont) {
	const ok = new Set(font.getCharacterSet());
	return (text: string) => {
		let out = '';
		for (const ch of text) {
			const cp = ch.codePointAt(0)!;
			if (ok.has(cp)) out += ch;
			else if (REPLACE[ch] !== undefined) out += REPLACE[ch];
			else out += ch.normalize('NFKD').replace(/[^\x20-\x7e]/g, '') || '?';
		}
		return out;
	};
}

class Writer {
	page!: PDFPage;
	y = 0;
	pages: PDFPage[] = [];
	readonly w: number;
	readonly h: number;
	readonly margin = 54;
	safe: (s: string) => string;

	constructor(
		readonly doc: PDFDocument,
		readonly f: Fonts,
		paper: 'letter' | 'a4'
	) {
		[this.w, this.h] = PAPER[paper];
		this.safe = makeSafe(f.sans);
		this.newPage();
	}

	get contentWidth() {
		return this.w - this.margin * 2;
	}

	newPage() {
		this.page = this.doc.addPage([this.w, this.h]);
		this.pages.push(this.page);
		this.y = this.h - this.margin;
	}

	ensure(height: number) {
		if (this.y - height < this.margin + 24) this.newPage();
	}

	text(s: string, x: number, size: number, font: PDFFont, color = INK) {
		this.page.drawText(this.safe(s), { x, y: this.y, size, font, color });
	}

	/** Wrap runs of styled text into lines no wider than `width`. */
	wrap(runs: Run[], width: number, size: number) {
		type Piece = { text: string; font: PDFFont; color: ReturnType<typeof rgb>; w: number };
		const lines: Piece[][] = [];
		let line: Piece[] = [];
		let lineW = 0;
		const push = () => {
			while (line.length && !line[line.length - 1]!.text.trim()) {
				lineW -= line[line.length - 1]!.w;
				line.pop();
			}
			lines.push(line);
			line = [];
			lineW = 0;
		};
		for (const r of runs) {
			const font = r.value || r.bold ? this.f.sansBold : this.f.sans;
			const color = INK;
			const tokens = this.safe(r.text).split(/(\s+)/).filter(Boolean);
			for (const t of tokens) {
				const w = font.widthOfTextAtSize(t, size);
				const space = /^\s+$/.test(t);
				if (space && !line.length) continue;
				if (!space && lineW + w > width && line.length) push();
				if (!space && w > width) {
					// hard-break a very long word
					let chunk = '';
					for (const ch of t) {
						if (font.widthOfTextAtSize(chunk + ch, size) > width && chunk) {
							line.push({ text: chunk, font, color, w: font.widthOfTextAtSize(chunk, size) });
							push();
							chunk = '';
						}
						chunk += ch;
					}
					if (chunk) {
						const cw = font.widthOfTextAtSize(chunk, size);
						line.push({ text: chunk, font, color, w: cw });
						lineW += cw;
					}
					continue;
				}
				line.push({ text: t, font, color, w });
				lineW += w;
			}
		}
		if (line.length) push();
		return lines;
	}

	paragraph(
		runs: Run[],
		opts: { size?: number; indent?: number; gap?: number; marker?: string } = {}
	) {
		const size = opts.size ?? 10.5;
		const lead = size * 1.42;
		const indent = opts.indent ?? 0;
		const lines = this.wrap(runs, this.contentWidth - indent, size);
		lines.forEach((pieces, i) => {
			this.ensure(lead);
			this.y -= lead;
			if (i === 0 && opts.marker) {
				this.text(opts.marker, this.margin + indent - 14, size, this.f.sans, MUTED);
			}
			let x = this.margin + indent;
			for (const p of pieces) {
				this.page.drawText(p.text, { x, y: this.y, size, font: p.font, color: p.color });
				x += p.w;
			}
		});
		this.y -= opts.gap ?? 0;
	}

	heading(s: string, level: 1 | 2 | 3) {
		const size = level === 1 ? 16 : level === 2 ? 13 : 11.5;
		const font = level === 3 ? this.f.sansBold : this.f.serifBold;
		this.ensure(size * 3);
		this.y -= level === 1 ? size * 1.5 : size * 1.25;
		this.text(s, this.margin, size, font, level === 1 ? ACCENT : INK);
		if (level === 1) {
			this.page.drawLine({
				start: { x: this.margin, y: this.y - 5 },
				end: { x: this.w - this.margin, y: this.y - 5 },
				thickness: 0.6,
				color: RULE
			});
			this.y -= 6;
		}
		this.y -= 2;
	}
}

function plain(text: string): Run[] {
	return [{ text, bold: false, value: null }];
}

function drawSchematic(w: Writer, grade: GradeResult, sizeId: string | null, height: number) {
	const sel = sizeId ?? grade.sizes[Math.floor((grade.sizes.length - 1) / 2)]?.id;
	if (!sel) return;
	const d = buildSchematic(grade, sel, sizeId ? { only: sizeId } : {});
	if (!d.outlines.length) return;
	const scale = Math.min(w.contentWidth / d.width, height / d.height);
	const boxH = d.height * scale;
	w.ensure(boxH + 10);
	const ox = w.margin + (w.contentWidth - d.width * scale) / 2;
	const oy = w.y;
	const px = (x: number) => ox + x * scale;
	const py = (y: number) => oy - y * scale;
	for (const ol of d.outlines) {
		for (const path of [ol.body, ol.sleeve]) {
			w.page.drawSvgPath(pathData(path), {
				x: ox,
				y: oy,
				scale,
				borderColor: ol.selected ? INK : GHOST,
				// pdf-lib scales the stroke with the path, so undo that here
				borderWidth: (ol.selected ? 1.1 : 0.45) / scale,
				color: ol.selected ? TINT : undefined
			});
		}
	}
	const fs = Math.max(6.5, Math.min(8.5, d.fontSize * scale));
	for (const dl of d.dims) {
		w.page.drawLine({
			start: { x: px(dl.x1), y: py(dl.y1) },
			end: { x: px(dl.x2), y: py(dl.y2) },
			thickness: 0.6,
			color: ACCENT
		});
		const vertical = Math.abs(dl.x1 - dl.x2) < 1e-9;
		const label = w.safe(dl.text);
		const tw = w.f.sans.widthOfTextAtSize(label, fs);
		const mx = (px(dl.x1) + px(dl.x2)) / 2;
		const my = (py(dl.y1) + py(dl.y2)) / 2;
		if (vertical) {
			const left = dl.side === 'left';
			w.page.drawText(label, {
				x: left ? mx - 3 : mx + 3,
				y: left ? my - tw / 2 : my + tw / 2,
				size: fs,
				font: w.f.sans,
				color: INK,
				rotate: degrees(left ? 90 : -90)
			});
		} else {
			const above = dl.side === 'above';
			w.page.drawText(label, {
				x: mx - tw / 2,
				y: above ? my + 3 : my - fs - 2,
				size: fs,
				font: w.f.sans,
				color: INK
			});
		}
	}
	w.y = oy - boxH - 8;
}

function writeDocument(w: Writer, doc: PatternDocument, grade: GradeResult) {
	const f = w.f;
	// Title block
	w.y -= 26;
	w.text(doc.title, w.margin, 26, f.serifBold);
	if (doc.size) {
		const label = `Size ${doc.size.label}`;
		const size = 13;
		const tw = f.sansBold.widthOfTextAtSize(w.safe(label), size);
		const bx = w.w - w.margin - tw - 20;
		w.page.drawRectangle({
			x: bx,
			y: w.y - 6,
			width: tw + 20,
			height: 26,
			color: ACCENT,
			opacity: 1
		});
		w.page.drawText(w.safe(label), {
			x: bx + 10,
			y: w.y + 1.5,
			size,
			font: f.sansBold,
			color: rgb(1, 1, 1)
		});
	}
	if (doc.designer) {
		w.y -= 18;
		w.text(`by ${doc.designer}`, w.margin, 11, f.serifItalic, MUTED);
	}
	if (doc.description) {
		w.y -= 6;
		w.paragraph(plain(doc.description), { size: 10, gap: 2 });
	}
	w.y -= 10;

	// Facts
	const labelW = 74;
	for (const fact of doc.facts) {
		const lines = w.wrap(plain(fact.value), w.contentWidth - labelW, 9.5);
		lines.forEach((pieces, i) => {
			w.ensure(14);
			w.y -= 13.5;
			if (i === 0) w.text(fact.label.toUpperCase(), w.margin, 7.5, f.sansBold, MUTED);
			let x = w.margin + labelW;
			for (const p of pieces) {
				w.page.drawText(p.text, { x, y: w.y, size: 9.5, font: p.font, color: INK });
				x += p.w;
			}
		});
	}

	// Measurements (two columns) + schematic
	if (doc.measurements.length) {
		w.y -= 8;
		w.heading('Finished measurements', 2);
		if (doc.size) {
			const colW = w.contentWidth / 2;
			const size = 9.5;
			const rows = Math.ceil(doc.measurements.length / 2);
			for (let r = 0; r < rows; r++) {
				w.ensure(14);
				w.y -= 13.5;
				for (let c = 0; c < 2; c++) {
					const m = doc.measurements[c * rows + r];
					if (!m) continue;
					const x = w.margin + c * colW;
					const label = w.safe(`${m.label}: `);
					w.page.drawText(label, { x, y: w.y, size, font: f.sansBold, color: INK });
					const lw = f.sansBold.widthOfTextAtSize(label, size);
					const lines = w.wrap(plain(m.value), colW - lw - 8, size);
					w.page.drawText(lines[0]?.map((p) => p.text).join('') ?? '', {
						x: x + lw,
						y: w.y,
						size,
						font: f.sans,
						color: INK
					});
				}
			}
		} else {
			for (const m of doc.measurements) {
				w.paragraph(
					[
						{ text: `${m.label}: `, bold: true, value: null },
						{ text: m.value, bold: false, value: null }
					],
					{ size: 9.5 }
				);
			}
		}
		w.y -= 10;
		drawSchematic(w, grade, doc.size?.id ?? null, doc.size ? 220 : 250);
	}

	// Instructions
	for (const b of doc.blocks) {
		switch (b.type) {
			case 'h1':
			case 'h2':
			case 'h3':
				w.heading(
					b.lines[0]!.map((r) => r.text).join(''),
					b.type === 'h1' ? 1 : b.type === 'h2' ? 2 : 3
				);
				break;
			case 'li':
			case 'ol':
				w.paragraph(b.lines[0]!, { indent: 16, marker: b.type === 'li' ? '•' : b.marker, gap: 1 });
				break;
			default:
				for (const line of b.lines) w.paragraph(line);
				w.y -= 6;
		}
	}
}

function footer(w: Writer, doc: PatternDocument) {
	const total = w.pages.length;
	w.pages.forEach((page, i) => {
		const left = w.safe(`${doc.title}${doc.size ? ` · Size ${doc.size.label}` : ''}`);
		page.drawLine({
			start: { x: w.margin, y: w.margin - 4 },
			end: { x: w.w - w.margin, y: w.margin - 4 },
			thickness: 0.5,
			color: RULE
		});
		page.drawText(left, { x: w.margin, y: w.margin - 16, size: 8, font: w.f.sans, color: MUTED });
		const right = `Page ${i + 1} of ${total}`;
		const rw = w.f.sans.widthOfTextAtSize(right, 8);
		page.drawText(right, {
			x: w.w - w.margin - rw,
			y: w.margin - 16,
			size: 8,
			font: w.f.sans,
			color: MUTED
		});
		const mid = 'Graded with Stitchgrade';
		const mw = w.f.serifItalic.widthOfTextAtSize(mid, 8);
		page.drawText(mid, {
			x: (w.w - mw) / 2,
			y: w.margin - 16,
			size: 8,
			font: w.f.serifItalic,
			color: GHOST
		});
	});
}

/** Render a pattern as PDF bytes: all sizes (sizeId = null) or a single size. */
export async function patternPdf(grade: GradeResult, sizeId: string | null): Promise<Uint8Array> {
	const p = grade.pattern;
	const doc = buildDocument(grade, sizeId);
	const pdf = await PDFDocument.create();
	pdf.setTitle(`${p.title}${doc.size ? ` — size ${doc.size.label}` : ''}`);
	if (p.designer) pdf.setAuthor(p.designer);
	pdf.setSubject(
		doc.size ? `Knitting pattern, size ${doc.size.label}` : 'Knitting pattern, all sizes'
	);
	pdf.setKeywords(['knitting', 'pattern', ...p.sizes.map((s) => s.label)]);
	pdf.setCreator(`Stitchgrade ${build.version}`);
	pdf.setProducer('Stitchgrade (pdf-lib)');
	pdf.setCreationDate(new Date());
	const fonts: Fonts = {
		sans: await pdf.embedFont(StandardFonts.Helvetica),
		sansBold: await pdf.embedFont(StandardFonts.HelveticaBold),
		serif: await pdf.embedFont(StandardFonts.TimesRoman),
		serifBold: await pdf.embedFont(StandardFonts.TimesRomanBold),
		serifItalic: await pdf.embedFont(StandardFonts.TimesRomanItalic)
	};
	const w = new Writer(pdf, fonts, p.formatting.paper);
	writeDocument(w, doc, grade);
	footer(w, doc);
	return pdf.save();
}

export function pdfName(grade: GradeResult, sizeId: string | null): string {
	const base = slugify(grade.pattern.title);
	const size = sizeId ? grade.sizes.find((s) => s.id === sizeId)?.label : null;
	return size ? `${base}-size-${slugify(size)}.pdf` : `${base}-all-sizes.pdf`;
}
