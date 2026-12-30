// Spreadsheet formula engine. Shared by the browser and by the server's Excel export.
export const colName = (n) => { let s = ''; for (n++; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s; return s; };
export const colIndex = (s) => [...s.toUpperCase()].reduce((a, c) => a * 26 + c.charCodeAt(0) - 64, 0) - 1;
export class FormulaError extends Error {}
const err = (c) => { throw new FormulaError(c); };

function tokenize(src) {
  const re = /\s*(?:(\d+(?:\.\d*)?(?:[eE][+-]?\d+)?|\.\d+)|"((?:[^"]|"")*)"|(\$?[A-Za-z]{1,3}\$?\d+(?::\$?[A-Za-z]{1,3}\$?\d+)?)(?![\w(])|([A-Za-z_][\w.]*)|(<=|>=|<>|[-+*/^&=<>(),%;]))/y;
  const out = []; re.lastIndex = 0;
  while (re.lastIndex < src.length) {
    if (!src.slice(re.lastIndex).trim()) break;
    const m = re.exec(src); if (!m) err('#ERROR!');
    if (m[1] !== undefined) out.push({ t: 'n', v: +m[1] }); else if (m[2] !== undefined) out.push({ t: 's', v: m[2].replace(/""/g, '"') });
    else if (m[3]) out.push({ t: 'r', v: m[3].replace(/\$/g, '').toUpperCase() }); else if (m[4]) out.push({ t: 'f', v: m[4].toUpperCase() }); else out.push({ t: 'o', v: m[5] });
  }
  return out;
}
const num = (v) => { if (Array.isArray(v)) v = v.flat()[0]; if (v === '' || v == null) return 0; if (typeof v === 'boolean') return +v; const n = typeof v === 'number' ? v : parseValue(v); return typeof n === 'number' ? n : err('#VALUE!'); };
const txt = (v) => { if (Array.isArray(v)) v = v.flat()[0]; return v == null ? '' : typeof v === 'boolean' ? (v ? 'TRUE' : 'FALSE') : String(v); };
const nums = (a) => a.flatMap((x) => (Array.isArray(x) ? x.flat().filter((v) => typeof v === 'number') : [num(x)]));
const crit = (c) => { const m = txt(c).match(/^(<=|>=|<>|<|>|=)?(.*)$/s), op = m[1] || '=', v = parseValue(m[2]); return (x) => { const a = typeof x === 'string' ? x.toLowerCase() : x, b = typeof v === 'string' ? v.toLowerCase() : v; if (op === '=') return a === b; if (op === '<>') return a !== b; if (typeof a !== typeof b) return false; return op === '<' ? a < b : op === '>' ? a > b : op === '<=' ? a <= b : a >= b; }; };
const round = (x, d) => { const p = 10 ** d; return (Math.sign(x) * Math.round((Math.abs(x) + Number.EPSILON) * p)) / p; };
const FN = {
  SUM: (...a) => nums(a).reduce((x, y) => x + y, 0), AVERAGE: (...a) => { const n = nums(a); return n.length ? n.reduce((x, y) => x + y, 0) / n.length : err('#DIV/0!'); },
  MIN: (...a) => (nums(a).length ? Math.min(...nums(a)) : 0), MAX: (...a) => (nums(a).length ? Math.max(...nums(a)) : 0), COUNT: (...a) => a.flatMap((x) => (Array.isArray(x) ? x.flat() : [x])).filter((v) => typeof v === 'number').length,
  COUNTA: (...a) => a.flatMap((x) => (Array.isArray(x) ? x.flat() : [x])).filter((v) => v !== '' && v != null).length, PRODUCT: (...a) => nums(a).reduce((x, y) => x * y, 1),
  MEDIAN: (...a) => { const n = nums(a).sort((x, y) => x - y), h = n.length >> 1; return !n.length ? err('#NUM!') : n.length % 2 ? n[h] : (n[h - 1] + n[h]) / 2; },
  ROUND: (x, d = 0) => round(num(x), num(d)), ABS: (x) => Math.abs(num(x)), SQRT: (x) => (num(x) < 0 ? err('#NUM!') : Math.sqrt(num(x))), POWER: (a, b) => num(a) ** num(b), MOD: (a, b) => (num(b) ? num(a) - num(b) * Math.floor(num(a) / num(b)) : err('#DIV/0!')), INT: (x) => Math.floor(num(x)), PI: () => Math.PI,
  AND: (...a) => a.flat(3).every(Boolean), OR: (...a) => a.flat(3).some(Boolean), NOT: (x) => !x,
  CONCATENATE: (...a) => a.map(txt).join(''), CONCAT: (...a) => a.flat(3).map(txt).join(''), LEN: (x) => txt(x).length, UPPER: (x) => txt(x).toUpperCase(), LOWER: (x) => txt(x).toLowerCase(), TRIM: (x) => txt(x).trim().replace(/ +/g, ' '), LEFT: (x, n = 1) => txt(x).slice(0, num(n)), RIGHT: (x, n = 1) => (num(n) ? txt(x).slice(-num(n)) : ''), MID: (x, s, n) => txt(x).substr(num(s) - 1, num(n)),
  COUNTIF: (r, c) => [r].flat(3).filter(crit(c)).length, SUMIF: (r, c, s) => { const t = crit(c), a = [r].flat(3), b = s ? [s].flat(3) : a; return a.reduce((x, v, i) => x + (t(v) && typeof b[i] === 'number' ? b[i] : 0), 0); },
};
export const FUNCTIONS = [...Object.keys(FN), 'IF', 'IFERROR', 'TRUE', 'FALSE'].sort();

export function parseValue(s) {
  if (typeof s !== 'string') return s;
  const t = s.trim(); if (!t) return s;
  if (/^(true|false)$/i.test(t)) return t.toLowerCase() === 'true';
  const m = t.match(/^(-)?([£$€¥])?\s?(-?(?:\d{1,3}(?:,\d{3})+|\d+)?(?:\.\d+)?(?:e[+-]?\d+)?)(%)?$/i);
  if (m && /\d/.test(m[3]) && !/^0\d/.test(m[3])) { const n = +m[3].replace(/,/g, '') * (m[1] ? -1 : 1); if (Number.isFinite(n)) return m[4] ? n / 100 : n; }
  return s;
}

/** rows: string[][]. Returns value(r, c) with caching; error results are strings such as "#DIV/0!". */
export function makeSheet(rows) {
  const cache = new Map(), busy = new Set();
  const raw = (r, c) => rows[r]?.[c] ?? '';
  function value(r, c) {
    const k = r + ',' + c; if (cache.has(k)) return cache.get(k);
    const s = raw(r, c); let v;
    if (typeof s === 'string' && s[0] === '=' && s.length > 1) {
      if (busy.has(k)) return '#CIRC!';
      busy.add(k);
      try { v = evaluate(s.slice(1)); if (Array.isArray(v)) v = v.flat()[0]; if (typeof v === 'number' && !Number.isFinite(v)) v = '#NUM!'; } catch (e) { v = e instanceof FormulaError ? e.message : '#ERROR!'; }
      busy.delete(k);
    } else v = parseValue(s);
    cache.set(k, v); return v;
  }
  const cell = (ref) => { const m = ref.match(/^([A-Z]+)(\d+)$/), v = value(+m[2] - 1, colIndex(m[1])); if (typeof v === 'string' && /^#[A-Z/0!]+[!?]$/.test(v)) err(v); return v; };
  function range(ref) {
    const [a, b] = ref.split(':').map((x) => x.match(/^([A-Z]+)(\d+)$/)); const out = [];
    const r1 = Math.min(+a[2], +b[2]), r2 = Math.min(Math.max(+a[2], +b[2]), Math.max(rows.length, r1)), c1 = Math.min(colIndex(a[1]), colIndex(b[1])), c2 = Math.max(colIndex(a[1]), colIndex(b[1]));
    for (let r = r1; r <= r2; r++) { const row = []; for (let c = c1; c <= c2; c++) row.push(cell(colName(c) + r)); out.push(row); }
    return out;
  }
  function evaluate(src) {
    const tk = tokenize(src); let i = 0;
    const is = (v) => tk[i]?.t === 'o' && tk[i].v === v; const eat = (v) => { if (!is(v)) err('#ERROR!'); i++; };
    const cmp = () => { let a = cat(); while (tk[i]?.t === 'o' && ['=', '<>', '<', '>', '<=', '>='].includes(tk[i].v)) { const o = tk[i++].v; let b = cat(); if (typeof a === 'string') a = a.toLowerCase(); if (typeof b === 'string') b = b.toLowerCase(); if (a === '' && typeof b === 'number') a = 0; if (b === '' && typeof a === 'number') b = 0; a = o === '=' ? a === b : o === '<>' ? a !== b : o === '<' ? a < b : o === '>' ? a > b : o === '<=' ? a <= b : a >= b; } return a; };
    const cat = () => { let a = add(); while (is('&')) { i++; a = txt(a) + txt(add()); } return a; };
    const add = () => { let a = mul(); while (is('+') || is('-')) { const o = tk[i++].v, b = mul(); a = o === '+' ? num(a) + num(b) : num(a) - num(b); } return a; };
    const mul = () => { let a = pow(); while (is('*') || is('/')) { const o = tk[i++].v, b = num(pow()); if (o === '/' && !b) err('#DIV/0!'); a = o === '*' ? num(a) * b : num(a) / b; } return a; };
    const pow = () => { let a = una(); while (is('^')) { i++; a = num(a) ** num(una()); } return a; };
    const una = () => { if (is('-')) { i++; return -num(una()); } if (is('+')) { i++; return una(); } let v = atom(); while (is('%')) { i++; v = num(v) / 100; } return v; };
    const lazy = () => { const st = i; try { return { v: cmp() }; } catch (e) { if (!(e instanceof FormulaError) || e.message === '#ERROR!') throw e; i = st; let d = 0; while (i < tk.length) { if (is('(')) d++; else if (is(')')) { if (!d) break; d--; } else if (!d && (is(',') || is(';'))) break; i++; } return { e }; } };
    const force = (x) => { if (!x) return ''; if (x.e) throw x.e; return x.v; };
    const atom = () => {
      const t = tk[i++]; if (!t) err('#ERROR!');
      if (t.t === 'n' || t.t === 's') return t.v;
      if (t.t === 'r') return t.v.includes(':') ? range(t.v) : cell(t.v);
      if (t.t === 'o' && t.v === '(') { const v = cmp(); eat(')'); return v; }
      if (t.t === 'f') {
        if (t.v === 'TRUE' || t.v === 'FALSE') { if (is('(')) { i++; eat(')'); } return t.v === 'TRUE'; }
        if (!is('(')) err('#NAME?'); i++;
        const a = []; if (!is(')')) for (;;) { a.push(lazy()); if (is(',') || is(';')) i++; else break; } eat(')');
        if (t.v === 'IF') return force(a[0]) ? (a[1] ? force(a[1]) : true) : (a[2] ? force(a[2]) : false);
        if (t.v === 'IFERROR') return a[0]?.e ? force(a[1]) : force(a[0]);
        if (!Object.hasOwn(FN, t.v)) err('#NAME?');
        return FN[t.v](...a.map(force));
      }
      return err('#ERROR!');
    };
    const v = cmp(); if (i < tk.length) err('#ERROR!'); return v;
  }
  return { value };
}
export function showValue(v) {
  if (v === true) return 'TRUE'; if (v === false) return 'FALSE';
  if (typeof v === 'number') return String(+v.toPrecision(12));
  return v ?? '';
}
export function parseCsv(text) {
  text = text.replace(/^\uFEFF/, ''); const first = text.split('\n', 1)[0], sep = ['\t', ';', ','].sort((a, b) => first.split(b).length - first.split(a).length)[0];
  const rows = [[]]; let cur = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; }
    else if (c === '"' && !cur) q = true; else if (c === sep) { rows.at(-1).push(cur); cur = ''; }
    else if (c === '\n') { rows.at(-1).push(cur.replace(/\r$/, '')); cur = ''; rows.push([]); } else cur += c;
  }
  rows.at(-1).push(cur); if (rows.at(-1).length === 1 && !rows.at(-1)[0]) rows.pop();
  return rows;
}
export const toCsv = (rows) => rows.map((r) => r.map((c) => { const s = String(c ?? ''); return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; }).join(',')).join('\r\n');
/** Moves cell references in a formula when a row or column is inserted (n = 1) or deleted (n = -1) at index i. */
export function adjustRefs(f, axis, i, n) {
  const row = axis === 'row';
  const one = (ref) => { const m = ref.match(/^(\$?)([A-Za-z]{1,3})(\$?)(\d+)$/), p = row ? +m[4] - 1 : colIndex(m[2]); return { m, p }; };
  const text = ({ m }, p) => (row ? `${m[1]}${m[2]}${m[3]}${p + 1}` : `${m[1]}${colName(p)}${m[3]}${m[4]}`);
  return f.replace(/"(?:[^"]|"")*"|\$?[A-Za-z]{1,3}\$?\d+(?::\$?[A-Za-z]{1,3}\$?\d+)?(?![\w(])/g, (t) => {
    if (t[0] === '"') return t;
    const [a, b] = t.split(':').map(one);
    if (n > 0) { const up = (x) => text(x, x.p >= i ? x.p + 1 : x.p); return b ? `${up(a)}:${up(b)}` : up(a); }
    if (!b) return a.p === i ? '#REF!' : text(a, a.p > i ? a.p - 1 : a.p);
    if (a.p === i && b.p === i) return '#REF!';
    return `${text(a, a.p > i ? a.p - 1 : a.p)}:${text(b, b.p >= i ? b.p - 1 : b.p)}`;
  });
}
