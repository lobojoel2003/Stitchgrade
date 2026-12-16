/**
 * A small, safe arithmetic expression language used for grading formulas and
 * template placeholders. No `eval`, no property access, no side effects.
 *
 *   (bust + ease) * sts_per_in
 *   roundTo(chest_sts * 0.9, 4)
 *   size_index >= 5 ? 2 : 1
 *   pick(1, 1, 2, 2, 3)
 */

export type Node =
	| { type: 'num'; value: number; start: number; end: number }
	| { type: 'ref'; name: string; start: number; end: number }
	| { type: 'unary'; op: '-' | '+' | '!'; arg: Node; start: number; end: number }
	| { type: 'binary'; op: BinaryOp; left: Node; right: Node; start: number; end: number }
	| { type: 'call'; name: string; args: Node[]; start: number; end: number }
	| { type: 'cond'; test: Node; then: Node; else: Node; start: number; end: number };

export type BinaryOp =
	'+' | '-' | '*' | '/' | '%' | '^' | '==' | '!=' | '<' | '<=' | '>' | '>=' | '&&' | '||';

export class ExpressionError extends Error {
	constructor(
		message: string,
		readonly start: number,
		readonly end: number = start + 1
	) {
		super(message);
		this.name = 'ExpressionError';
	}
}

type Token =
	| { t: 'num'; v: number; s: number; e: number }
	| { t: 'id'; v: string; s: number; e: number }
	| { t: 'op'; v: string; s: number; e: number }
	| { t: 'eof'; s: number; e: number };

const OPERATORS = [
	'==',
	'!=',
	'<=',
	'>=',
	'&&',
	'||',
	'+',
	'-',
	'*',
	'/',
	'%',
	'^',
	'<',
	'>',
	'!',
	'(',
	')',
	',',
	'?',
	':'
];

const IDENT_START = /[A-Za-z_]/;
const IDENT_PART = /[A-Za-z0-9_]/;

function tokenize(src: string): Token[] {
	const tokens: Token[] = [];
	let i = 0;
	while (i < src.length) {
		const ch = src[i]!;
		if (ch === ' ' || ch === '\t' || ch === '\n' || ch === '\r') {
			i++;
			continue;
		}
		if (/[0-9]/.test(ch) || (ch === '.' && /[0-9]/.test(src[i + 1] ?? ''))) {
			const start = i;
			while (i < src.length && /[0-9]/.test(src[i]!)) i++;
			if (src[i] === '.') {
				i++;
				while (i < src.length && /[0-9]/.test(src[i]!)) i++;
			}
			if (src[i] === 'e' || src[i] === 'E') {
				const save = i;
				i++;
				if (src[i] === '+' || src[i] === '-') i++;
				if (!/[0-9]/.test(src[i] ?? '')) i = save;
				else while (i < src.length && /[0-9]/.test(src[i]!)) i++;
			}
			tokens.push({ t: 'num', v: Number(src.slice(start, i)), s: start, e: i });
			continue;
		}
		if (IDENT_START.test(ch)) {
			const start = i;
			i++;
			while (i < src.length) {
				const c = src[i]!;
				if (IDENT_PART.test(c)) {
					i++;
				} else if (c === '.' && IDENT_START.test(src[i + 1] ?? '')) {
					i += 2;
				} else break;
			}
			tokens.push({ t: 'id', v: src.slice(start, i), s: start, e: i });
			continue;
		}
		const op = OPERATORS.find((o) => src.startsWith(o, i));
		if (op) {
			tokens.push({ t: 'op', v: op, s: i, e: i + op.length });
			i += op.length;
			continue;
		}
		throw new ExpressionError(`Unexpected character "${ch}"`, i);
	}
	tokens.push({ t: 'eof', s: src.length, e: src.length });
	return tokens;
}

class Parser {
	private pos = 0;
	constructor(private readonly tokens: Token[]) {}

	private peek(): Token {
		return this.tokens[this.pos]!;
	}

	private next(): Token {
		return this.tokens[this.pos++]!;
	}

	private isOp(v: string): boolean {
		const tok = this.peek();
		return tok.t === 'op' && tok.v === v;
	}

	private expectOp(v: string): Token {
		const tok = this.peek();
		if (tok.t === 'op' && tok.v === v) return this.next();
		throw new ExpressionError(
			tok.t === 'eof' ? `Expected "${v}" but the formula ended` : `Expected "${v}"`,
			tok.s,
			tok.e
		);
	}

	parse(): Node {
		const tok = this.peek();
		if (tok.t === 'eof') throw new ExpressionError('Empty formula', 0);
		const node = this.ternary();
		const rest = this.peek();
		if (rest.t !== 'eof') throw new ExpressionError('Unexpected input', rest.s, rest.e);
		return node;
	}

	private ternary(): Node {
		const test = this.binary(0);
		if (this.isOp('?')) {
			this.next();
			const then = this.ternary();
			this.expectOp(':');
			const otherwise = this.ternary();
			return { type: 'cond', test, then, else: otherwise, start: test.start, end: otherwise.end };
		}
		return test;
	}

	private static readonly LEVELS: string[][] = [
		['||'],
		['&&'],
		['==', '!=', '<', '<=', '>', '>='],
		['+', '-'],
		['*', '/', '%']
	];

	private binary(level: number): Node {
		if (level >= Parser.LEVELS.length) return this.unary();
		const ops = Parser.LEVELS[level]!;
		let left = this.binary(level + 1);
		for (;;) {
			const tok = this.peek();
			if (tok.t === 'op' && ops.includes(tok.v)) {
				this.next();
				const right = this.binary(level + 1);
				left = {
					type: 'binary',
					op: tok.v as BinaryOp,
					left,
					right,
					start: left.start,
					end: right.end
				};
			} else return left;
		}
	}

	private unary(): Node {
		const tok = this.peek();
		if (tok.t === 'op' && (tok.v === '-' || tok.v === '+' || tok.v === '!')) {
			this.next();
			const arg = this.unary();
			return { type: 'unary', op: tok.v, arg, start: tok.s, end: arg.end };
		}
		return this.power();
	}

	private power(): Node {
		const base = this.primary();
		if (this.isOp('^')) {
			this.next();
			const exp = this.unary();
			return { type: 'binary', op: '^', left: base, right: exp, start: base.start, end: exp.end };
		}
		return base;
	}

	private primary(): Node {
		const tok = this.next();
		if (tok.t === 'num') return { type: 'num', value: tok.v, start: tok.s, end: tok.e };
		if (tok.t === 'id') {
			if (this.isOp('(')) {
				this.next();
				const args: Node[] = [];
				if (!this.isOp(')')) {
					args.push(this.ternary());
					while (this.isOp(',')) {
						this.next();
						args.push(this.ternary());
					}
				}
				const close = this.expectOp(')');
				return { type: 'call', name: tok.v, args, start: tok.s, end: close.e };
			}
			return { type: 'ref', name: tok.v, start: tok.s, end: tok.e };
		}
		if (tok.t === 'op' && tok.v === '(') {
			const inner = this.ternary();
			const close = this.expectOp(')');
			return { ...inner, start: tok.s, end: close.e };
		}
		if (tok.t === 'eof') throw new ExpressionError('The formula ended unexpectedly', tok.s);
		throw new ExpressionError(`Unexpected "${tok.v}"`, tok.s, tok.e);
	}
}

const cache = new Map<string, Node>();

/** Parse an expression into an AST. Results are memoised by source text. */
export function parseExpression(src: string): Node {
	const hit = cache.get(src);
	if (hit) return hit;
	const node = new Parser(tokenize(src)).parse();
	if (cache.size > 2000) cache.clear();
	cache.set(src, node);
	return node;
}

/** All identifiers referenced by an expression (function names excluded). */
export function collectRefs(node: Node, into: Set<string> = new Set()): Set<string> {
	switch (node.type) {
		case 'ref':
			into.add(node.name);
			break;
		case 'unary':
			collectRefs(node.arg, into);
			break;
		case 'binary':
			collectRefs(node.left, into);
			collectRefs(node.right, into);
			break;
		case 'call':
			for (const a of node.args) collectRefs(a, into);
			break;
		case 'cond':
			collectRefs(node.test, into);
			collectRefs(node.then, into);
			collectRefs(node.else, into);
			break;
		case 'num':
			break;
	}
	return into;
}

/** Resolves an identifier to a number, or returns undefined when unknown. */
export type Scope = (name: string) => number | undefined;

/** Round `x` to the nearest number of the form `multiple * k + plus`. */
export function roundToRepeat(x: number, multiple: number, plus = 0, mode: RoundMode = 'nearest') {
	if (!(multiple > 0)) return x;
	const k = (x - plus) / multiple;
	const r = mode === 'up' ? Math.ceil(k - 1e-9) : mode === 'down' ? Math.floor(k + 1e-9) : round(k);
	return r * multiple + plus;
}

export type RoundMode = 'nearest' | 'up' | 'down';

/** Round half away from zero, tolerant of floating-point noise (2.4999999 → 2, 2.5 → 3). */
export function round(x: number): number {
	const fixed = Math.round(Math.abs(x) * 1e9) / 1e9;
	return Math.sign(x) * Math.floor(fixed + 0.5);
}

function nearestParity(x: number, parity: 0 | 1): number {
	const r = round(x);
	if (Math.abs(r % 2) === parity) return r;
	// pick the closer neighbour; ties go up
	return x >= r ? r + 1 : r - 1;
}

type Fn = { min: number; max: number; fn: (...a: number[]) => number; doc: string };

export const FUNCTIONS: Record<string, Fn> = {
	round: {
		min: 1,
		max: 2,
		fn: (x, step = 1) => round(x / step) * step,
		doc: 'round(x, step?) — nearest whole number, or nearest multiple of step'
	},
	floor: {
		min: 1,
		max: 2,
		fn: (x, step = 1) => Math.floor(x / step + 1e-9) * step,
		doc: 'floor(x, step?) — round down'
	},
	ceil: {
		min: 1,
		max: 2,
		fn: (x, step = 1) => Math.ceil(x / step - 1e-9) * step,
		doc: 'ceil(x, step?) — round up'
	},
	roundTo: {
		min: 2,
		max: 3,
		fn: (x, m, plus = 0) => roundToRepeat(x, m, plus, 'nearest'),
		doc: 'roundTo(x, multiple, plus?) — nearest multiple of a stitch repeat (+ edge stitches)'
	},
	roundUpTo: {
		min: 2,
		max: 3,
		fn: (x, m, plus = 0) => roundToRepeat(x, m, plus, 'up'),
		doc: 'roundUpTo(x, multiple, plus?) — next multiple of a repeat at or above x'
	},
	roundDownTo: {
		min: 2,
		max: 3,
		fn: (x, m, plus = 0) => roundToRepeat(x, m, plus, 'down'),
		doc: 'roundDownTo(x, multiple, plus?) — previous multiple of a repeat at or below x'
	},
	even: { min: 1, max: 1, fn: (x) => nearestParity(x, 0), doc: 'even(x) — nearest even number' },
	odd: { min: 1, max: 1, fn: (x) => nearestParity(x, 1), doc: 'odd(x) — nearest odd number' },
	min: { min: 1, max: 64, fn: (...a) => Math.min(...a), doc: 'min(a, b, …)' },
	max: { min: 1, max: 64, fn: (...a) => Math.max(...a), doc: 'max(a, b, …)' },
	abs: { min: 1, max: 1, fn: (x) => Math.abs(x), doc: 'abs(x)' },
	sqrt: { min: 1, max: 1, fn: (x) => Math.sqrt(x), doc: 'sqrt(x)' },
	clamp: {
		min: 3,
		max: 3,
		fn: (x, lo, hi) => Math.min(Math.max(x, lo), hi),
		doc: 'clamp(x, low, high)'
	},
	if: { min: 3, max: 3, fn: (c, a, b) => (c ? a : b), doc: 'if(condition, then, else)' }
};

/** Functions that need the evaluation context rather than just their arguments. */
const CONTEXT_FUNCTIONS = new Set(['pick']);

export const FUNCTION_DOCS: Record<string, string> = {
	...Object.fromEntries(Object.entries(FUNCTIONS).map(([k, v]) => [k, v.doc])),
	pick: 'pick(a, b, c, …) — one value per size, in size order (the last value repeats)'
};

export interface EvalContext {
	scope: Scope;
	/** zero-based index of the size being graded, used by pick() */
	sizeIndex?: number;
}

function num(v: number, node: Node): number {
	if (Number.isNaN(v))
		throw new ExpressionError('The result is not a number', node.start, node.end);
	if (!Number.isFinite(v)) throw new ExpressionError('Division by zero', node.start, node.end);
	return v;
}

/** Evaluate an AST. Throws ExpressionError on unknown names, bad arity or division by zero. */
export function evaluate(node: Node, ctx: EvalContext): number {
	switch (node.type) {
		case 'num':
			return node.value;
		case 'ref': {
			const v = ctx.scope(node.name);
			if (v === undefined)
				throw new ExpressionError(`Unknown name "${node.name}"`, node.start, node.end);
			if (Number.isNaN(v))
				throw new ExpressionError(
					`"${node.name}" has no value for this size`,
					node.start,
					node.end
				);
			return v;
		}
		case 'unary': {
			const a = evaluate(node.arg, ctx);
			return node.op === '-' ? -a : node.op === '+' ? a : a ? 0 : 1;
		}
		case 'binary': {
			if (node.op === '&&') return evaluate(node.left, ctx) && evaluate(node.right, ctx) ? 1 : 0;
			if (node.op === '||') return evaluate(node.left, ctx) || evaluate(node.right, ctx) ? 1 : 0;
			const a = evaluate(node.left, ctx);
			const b = evaluate(node.right, ctx);
			switch (node.op) {
				case '+':
					return a + b;
				case '-':
					return a - b;
				case '*':
					return a * b;
				case '/':
					return num(a / b, node);
				case '%':
					return num(a % b, node);
				case '^':
					return num(a ** b, node);
				case '==':
					return Math.abs(a - b) < 1e-9 ? 1 : 0;
				case '!=':
					return Math.abs(a - b) >= 1e-9 ? 1 : 0;
				case '<':
					return a < b ? 1 : 0;
				case '<=':
					return a <= b + 1e-9 ? 1 : 0;
				case '>':
					return a > b ? 1 : 0;
				case '>=':
					return a >= b - 1e-9 ? 1 : 0;
			}
			break;
		}
		case 'cond':
			return evaluate(node.test, ctx) ? evaluate(node.then, ctx) : evaluate(node.else, ctx);
		case 'call': {
			if (CONTEXT_FUNCTIONS.has(node.name)) {
				if (node.args.length < 1)
					throw new ExpressionError('pick() needs at least one value', node.start, node.end);
				const i = Math.min(Math.max(ctx.sizeIndex ?? 0, 0), node.args.length - 1);
				return evaluate(node.args[i]!, ctx);
			}
			const f = FUNCTIONS[node.name];
			if (!f) throw new ExpressionError(`Unknown function "${node.name}"`, node.start, node.end);
			if (node.args.length < f.min || node.args.length > f.max) {
				const want = f.min === f.max ? `${f.min}` : `${f.min}–${f.max}`;
				throw new ExpressionError(
					`${node.name}() takes ${want} argument${f.max === 1 ? '' : 's'}`,
					node.start,
					node.end
				);
			}
			if (node.name === 'if') {
				return evaluate(node.args[0]!, ctx)
					? evaluate(node.args[1]!, ctx)
					: evaluate(node.args[2]!, ctx);
			}
			const args = node.args.map((a) => evaluate(a, ctx));
			return num(f.fn(...args), node);
		}
	}
	/* c8 ignore next 2 */
	const bad = node as Node;
	throw new ExpressionError('Unsupported expression', bad.start, bad.end);
}

/** Convenience: parse + evaluate. */
export function evaluateExpression(src: string, ctx: EvalContext): number {
	return evaluate(parseExpression(src), ctx);
}

/** Returns the root of a dotted identifier ("sleeve_dec.every" → "sleeve_dec"). */
export function refRoot(name: string): string {
	const dot = name.indexOf('.');
	return dot === -1 ? name : name.slice(0, dot);
}

/** If the expression is a single bare identifier, return it. */
export function bareRef(src: string): string | null {
	try {
		const node = parseExpression(src);
		return node.type === 'ref' ? node.name : null;
	} catch {
		return null;
	}
}
