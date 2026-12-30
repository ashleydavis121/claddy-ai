// Creates genuine Word (.docx), Excel (.xlsx) and PowerPoint (.pptx) files.
import { makeZip } from './zip.js';
import { colName, makeSheet } from '../shared/formula.js';

const X = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const esc = (s) => String(s ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const PKG = 'http://schemas.openxmlformats.org/package/2006';
const rels = (list) => `${X}<Relationships xmlns="${PKG}/relationships">${list.map(([id, type, target, ext]) => `<Relationship Id="${id}" Type="${REL}/${type}" Target="${esc(target)}"${ext ? ' TargetMode="External"' : ''}/>`).join('')}</Relationships>`;
const types = (defs, over) => `${X}<Types xmlns="${PKG}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>${defs.map(([e, t]) => `<Default Extension="${e}" ContentType="${t}"/>`).join('')}${over.map(([p, t]) => `<Override PartName="${p}" ContentType="application/vnd.openxmlformats-officedocument.${t}+xml"/>`).join('')}</Types>`;

/* ---------- HTML -> simple blocks (shared by docx, md and txt) ---------- */
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '—', hellip: '…', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', bull: '•', pound: '£', euro: '€', copy: '©' };
const unent = (s) => s.replace(/&(#x?[0-9a-f]+|\w+);/gi, (m, e) => { try { return e[0] === '#' ? String.fromCodePoint(/^#x/i.test(e) ? parseInt(e.slice(2), 16) : +e.slice(1)) : ENT[e.toLowerCase()] ?? m; } catch { return m; } });
export function htmlBlocks(html) {
  const blocks = []; let cur = null, row = null, cell = null; const lists = [], fmt = { b: 0, i: 0, u: 0, s: 0, code: 0 }, links = []; let pre = 0, quote = 0, head = 0;
  const open = (type) => { flush(); cur = { type, runs: [], level: Math.max(0, lists.length - 1), n: 0 }; };
  const flush = () => { if (cur && (cur.runs.length || cur.keep)) blocks.push(cur); cur = null; };
  const add = (t) => {
    if (!pre) t = t.replace(/\s+/g, ' ');
    const target = cell || cur; if (!t || (!pre && !t.trim() && !(target?.runs.length))) return;
    if (!target) open(quote ? 'quote' : 'p');
    const into = (cell || cur).runs; if (!pre && !into.length) t = t.trimStart();
    into.push({ t, b: fmt.b > 0 || head > 0, i: fmt.i > 0, u: fmt.u > 0, s: fmt.s > 0, code: fmt.code > 0, href: links.at(-1) });
  };
  for (const m of String(html).replace(/<!--[\s\S]*?-->|<(script|style)\b[\s\S]*?<\/\1>/gi, '').matchAll(/<(\/?)([a-z][a-z0-9]*)((?:"[^"]*"|'[^']*'|[^>"'])*)>|([^<]+|<)/gi)) {
    if (m[4] !== undefined) { add(unent(m[4])); continue; }
    const end = !!m[1], tag = m[2].toLowerCase(), k = { b: 'b', strong: 'b', i: 'i', em: 'i', u: 'u', s: 's', strike: 's', del: 's', code: 'code' }[tag];
    if (k) { fmt[k] = Math.max(0, fmt[k] + (end ? -1 : 1)); continue; }
    if (tag === 'a') { if (end) links.pop(); else links.push(/^(https?:|mailto:)/i.test(unent(m[3].match(/href\s*=\s*"([^"]*)"/i)?.[1] || '')) ? unent(m[3].match(/href\s*=\s*"([^"]*)"/i)[1]) : undefined); continue; }
    if (tag === 'br') { const t = cell || cur; if (t) t.runs.push({ br: 1 }); continue; }
    if (tag === 'hr') { flush(); blocks.push({ type: 'hr', runs: [] }); continue; }
    if (tag === 'table') { flush(); if (!end) blocks.push({ type: 'table', rows: [], runs: [] }); continue; }
    if (tag === 'tr') { if (!end) { row = []; const t = blocks.findLast((b) => b.type === 'table'); if (t) t.rows.push(row); } else row = null; continue; }
    if (tag === 'td' || tag === 'th') { if (!end) { cell = { runs: [], head: tag === 'th' }; head = tag === 'th' ? 1 : 0; row?.push(cell); } else { cell = null; head = 0; } continue; }
    if (cell) { if (/^(p|div)$/.test(tag) && end && cell.runs.length) cell.runs.push({ br: 1 }); continue; }
    if (tag === 'ul' || tag === 'ol') { flush(); if (end) lists.pop(); else lists.push({ tag, n: 0 }); continue; }
    if (tag === 'li') { flush(); if (!end) { const l = lists.at(-1) || { tag: 'ul', n: 0 }; open(l.tag); cur.n = ++l.n; } continue; }
    if (tag === 'blockquote') { flush(); quote += end ? -1 : 1; continue; }
    if (tag === 'pre') { flush(); pre = end ? 0 : 1; if (!end) open('pre'); continue; }
    if (/^h[1-6]$/.test(tag)) { flush(); if (!end) open('h' + Math.min(3, +tag[1])); continue; }
    if (/^(p|div|section|article|header|footer|figure)$/.test(tag) && !(cur && /^[uo]l$/.test(cur.type) && !cur.runs.length)) { flush(); if (!end && tag === 'p') open(quote ? 'quote' : 'p'); }
  }
  flush();
  for (const b of blocks) for (const o of b.rows ? b.rows.flat() : [b]) while (o.runs.length && (o.runs.at(-1).br || !o.runs.at(-1).t?.trim())) o.runs.pop();
  return blocks;
}
const plain = (runs) => runs.map((r) => (r.br ? '\n' : r.t)).join('');
export const htmlToText = (html) => htmlBlocks(html).map((b) => (b.type === 'hr' ? '----------' : b.rows ? b.rows.map((r) => r.map((c) => plain(c.runs)).join('\t')).join('\n') : (b.type === 'ul' ? '  '.repeat(b.level) + '• ' : b.type === 'ol' ? '  '.repeat(b.level) + b.n + '. ' : '') + plain(b.runs))).join('\n\n').replace(/^((?: *• | *\d+\. ).*)\n\n(?= *(?:• |\d+\. ))/gm, '$1\n');
const md = (runs) => runs.map((r) => { if (r.br) return '  \n'; const [, a, t, z] = r.t.match(/^(\s*)([\s\S]*?)(\s*)$/); if (!t) return r.t; let s = r.code ? '`' + t + '`' : t; if (r.b) s = `**${s}**`; if (r.i) s = `*${s}*`; if (r.s) s = `~~${s}~~`; if (r.href) s = `[${s}](${r.href})`; return a + s + z; }).join('');
export const htmlToMd = (html) => htmlBlocks(html).map((b) => (b.type === 'hr' ? '---' : b.rows ? b.rows.map((r, i) => `| ${r.map((c) => plain(c.runs).replace(/\n/g, ' ').replace(/\|/g, '\\|')).join(' | ')} |${i ? '' : '\n|' + r.map(() => ' --- |').join('')}`).join('\n') : b.type === 'pre' ? '```\n' + plain(b.runs) + '\n```' : ({ h1: '# ', h2: '## ', h3: '### ', quote: '> ', ul: '  '.repeat(b.level) + '- ', ol: '   '.repeat(b.level) + b.n + '. ' }[b.type] || '') + md(b.runs))).join('\n\n').replace(/^( *(?:- |\d+\. ).*)\n\n(?= *(?:- |\d+\. ))/gm, '$1\n') + '\n';

/* ---------- Word ---------- */
export function makeDocx(title, html) {
  const links = [], nums = []; const blocks = htmlBlocks(html);
  const run = (r) => {
    if (r.br) return '<w:r><w:br/></w:r>';
    const pr = (r.href ? '<w:rStyle w:val="Hyperlink"/>' : '') + (r.code ? '<w:rFonts w:ascii="Consolas" w:hAnsi="Consolas"/>' : '') + (r.b ? '<w:b/>' : '') + (r.i ? '<w:i/>' : '') + (r.s ? '<w:strike/>' : '') + (r.u ? '<w:u w:val="single"/>' : '');
    const x = `<w:r>${pr ? `<w:rPr>${pr}</w:rPr>` : ''}${r.t.split('\n').map((l) => `<w:t xml:space="preserve">${esc(l)}</w:t>`).join('<w:br/>')}</w:r>`;
    if (!r.href) return x; links.push(r.href); return `<w:hyperlink r:id="rL${links.length}">${x}</w:hyperlink>`;
  };
  const para = (runs, pr = '') => `<w:p>${pr ? `<w:pPr>${pr}</w:pPr>` : ''}${runs.map(run).join('')}</w:p>`;
  let list = 0, prev = null;
  const body = blocks.map((b) => {
    let x;
    if (b.type === 'ol') { if (prev?.type !== 'ol' && !(prev?.type === 'ul' && prev.level > b.level) || (b.n === 1 && b.level === 0)) nums.push(1); list = nums.length + 1; }
    if (b.type === 'hr') x = para([], '<w:pBdr><w:bottom w:val="single" w:sz="6" w:space="1" w:color="999999"/></w:pBdr>');
    else if (b.rows) {
      const n = Math.max(1, ...b.rows.map((r) => r.length)), w = Math.floor(9026 / n);
      x = `<w:tbl><w:tblPr><w:tblStyle w:val="TableGrid"/><w:tblW w:w="${w * n}" w:type="dxa"/></w:tblPr><w:tblGrid>${`<w:gridCol w:w="${w}"/>`.repeat(n)}</w:tblGrid>${b.rows.filter((r) => r.length).map((r) => `<w:tr>${Array.from({ length: n }, (_, i) => `<w:tc><w:tcPr><w:tcW w:w="${w}" w:type="dxa"/>${r[i]?.head ? '<w:shd w:val="clear" w:color="auto" w:fill="EDE7FB"/>' : ''}</w:tcPr>${para(r[i]?.runs || [], '<w:spacing w:before="60" w:after="60"/>')}</w:tc>`).join('')}</w:tr>`).join('')}</w:tbl>${para([])}`;
    } else x = para(b.runs, { h1: '<w:pStyle w:val="Heading1"/>', h2: '<w:pStyle w:val="Heading2"/>', h3: '<w:pStyle w:val="Heading3"/>', quote: '<w:pStyle w:val="Quote"/>', pre: '<w:shd w:val="clear" w:color="auto" w:fill="F3F3F6"/>', ul: `<w:pStyle w:val="ListParagraph"/><w:numPr><w:ilvl w:val="${Math.min(b.level, 5)}"/><w:numId w:val="1"/></w:numPr>`, ol: `<w:pStyle w:val="ListParagraph"/><w:numPr><w:ilvl w:val="${Math.min(b.level, 5)}"/><w:numId w:val="${list}"/></w:numPr>` }[b.type]);
    prev = b; return x;
  }).join('');
  const lvls = (f) => Array.from({ length: 6 }, (_, i) => `<w:lvl w:ilvl="${i}"><w:start w:val="1"/><w:numFmt w:val="${f ? 'decimal' : 'bullet'}"/><w:lvlText w:val="${f ? `%${i + 1}.` : i % 2 ? '◦' : '•'}"/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="${720 + i * 360}" w:hanging="360"/></w:pPr></w:lvl>`).join('');
  const W = `xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="${REL}"`;
  const h = (n, sz) => `<w:style w:type="paragraph" w:styleId="Heading${n}"><w:name w:val="heading ${n}"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/><w:spacing w:before="${360 - n * 60}" w:after="120"/><w:outlineLvl w:val="${n - 1}"/></w:pPr><w:rPr><w:b/><w:color w:val="3B1A8F"/><w:sz w:val="${sz}"/></w:rPr></w:style>`;
  return makeZip([
    { name: '[Content_Types].xml', data: types([], [['/word/document.xml', 'wordprocessingml.document.main'], ['/word/styles.xml', 'wordprocessingml.styles'], ['/word/numbering.xml', 'wordprocessingml.numbering']]) },
    { name: '_rels/.rels', data: rels([['rId1', 'officeDocument', 'word/document.xml']]) },
    { name: 'word/_rels/document.xml.rels', data: rels([['rId1', 'styles', 'styles.xml'], ['rId2', 'numbering', 'numbering.xml'], ...links.map((l, i) => [`rL${i + 1}`, 'hyperlink', l, 1])]) },
    { name: 'word/document.xml', data: `${X}<w:document ${W}><w:body>${body || '<w:p/>'}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440" w:header="708" w:footer="708" w:gutter="0"/></w:sectPr></w:body></w:document>` },
    { name: 'word/styles.xml', data: `${X}<w:styles ${W}><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Calibri"/><w:sz w:val="22"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="160" w:line="264" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>${h(1, 36)}${h(2, 28)}${h(3, 24)}<w:style w:type="paragraph" w:styleId="Quote"><w:name w:val="Quote"/><w:basedOn w:val="Normal"/><w:pPr><w:ind w:left="567" w:right="567"/></w:pPr><w:rPr><w:i/><w:color w:val="555555"/></w:rPr></w:style><w:style w:type="paragraph" w:styleId="ListParagraph"><w:name w:val="List Paragraph"/><w:basedOn w:val="Normal"/><w:pPr><w:spacing w:after="60"/></w:pPr></w:style><w:style w:type="character" w:styleId="Hyperlink"><w:name w:val="Hyperlink"/><w:rPr><w:color w:val="0563C1"/><w:u w:val="single"/></w:rPr></w:style><w:style w:type="table" w:styleId="TableGrid"><w:name w:val="Table Grid"/><w:tblPr><w:tblBorders>${['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map((s) => `<w:${s} w:val="single" w:sz="4" w:space="0" w:color="B8B0CC"/>`).join('')}</w:tblBorders></w:tblPr></w:style></w:styles>` },
    { name: 'word/numbering.xml', data: `${X}<w:numbering ${W}><w:abstractNum w:abstractNumId="0">${lvls(0)}</w:abstractNum><w:abstractNum w:abstractNumId="1">${lvls(1)}</w:abstractNum><w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num>${nums.map((_, i) => `<w:num w:numId="${i + 2}"><w:abstractNumId w:val="1"/><w:lvlOverride w:ilvl="0"><w:startOverride w:val="1"/></w:lvlOverride></w:num>`).join('')}</w:numbering>` },
  ]);
}

/* ---------- Excel ---------- */
export function makeXlsx(title, rows) {
  const s = makeSheet(rows), M = 'xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"', width = [];
  const body = rows.map((r, i) => {
    const cells = r.map((c, j) => {
      const raw = String(c ?? ''); if (raw === '') return '';
      const v = s.value(i, j), ref = colName(j) + (i + 1), f = raw[0] === '=' && raw.length > 1 ? `<f>${esc(raw.slice(1))}</f>` : '';
      width[j] = Math.min(60, Math.max(width[j] || 9, String(f ? v : raw).length + 2));
      const st = i === 0 && typeof v === 'string' && !f ? ' s="1"' : /^-?[£$€]/.test(raw.trim()) && typeof v === 'number' ? ` s="${{ '£': 2, $: 3, '€': 4 }[raw.match(/[£$€]/)[0]]}"` : /%$/.test(raw.trim()) && typeof v === 'number' ? ' s="5"' : '';
      if (typeof v === 'number') return `<c r="${ref}"${st}>${f}<v>${v}</v></c>`;
      if (typeof v === 'boolean') return `<c r="${ref}" t="b">${f}<v>${+v}</v></c>`;
      if (f) return /^#(DIV\/0!|VALUE!|NAME\?|NUM!|REF!)$/.test(v) ? `<c r="${ref}" t="e">${f}<v>${v}</v></c>` : `<c r="${ref}" t="str">${f}<v>${esc(v)}</v></c>`;
      return `<c r="${ref}"${st} t="inlineStr"><is><t xml:space="preserve">${esc(raw)}</t></is></c>`;
    }).join('');
    return cells ? `<row r="${i + 1}">${cells}</row>` : '';
  }).join('');
  const cols = Array.from(width, (w, i) => (w ? `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>` : '')).join('');
  const sheetName = esc((title.replace(/[\\/?*[\]:']/g, ' ').trim() || 'Sheet1').slice(0, 31));
  return makeZip([
    { name: '[Content_Types].xml', data: types([], [['/xl/workbook.xml', 'spreadsheetml.sheet.main'], ['/xl/worksheets/sheet1.xml', 'spreadsheetml.worksheet'], ['/xl/styles.xml', 'spreadsheetml.styles']]) },
    { name: '_rels/.rels', data: rels([['rId1', 'officeDocument', 'xl/workbook.xml']]) },
    { name: 'xl/workbook.xml', data: `${X}<workbook ${M} xmlns:r="${REL}"><sheets><sheet name="${sheetName}" sheetId="1" r:id="rId1"/></sheets><calcPr calcId="0" fullCalcOnLoad="1"/></workbook>` },
    { name: 'xl/_rels/workbook.xml.rels', data: rels([['rId1', 'worksheet', 'worksheets/sheet1.xml'], ['rId2', 'styles', 'styles.xml']]) },
    { name: 'xl/worksheets/sheet1.xml', data: `${X}<worksheet ${M}>${cols ? `<cols>${cols}</cols>` : ''}<sheetData>${body}</sheetData></worksheet>` },
    { name: 'xl/styles.xml', data: `${X}<styleSheet ${M}><numFmts count="3"><numFmt numFmtId="164" formatCode="&quot;£&quot;#,##0.00"/><numFmt numFmtId="165" formatCode="&quot;$&quot;#,##0.00"/><numFmt numFmtId="166" formatCode="&quot;€&quot;#,##0.00"/></numFmts><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFEDE7FB"/></patternFill></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="6"><xf xfId="0"/><xf fontId="1" fillId="2" applyFont="1" applyFill="1"/><xf numFmtId="164" applyNumberFormat="1"/><xf numFmtId="165" applyNumberFormat="1"/><xf numFmtId="166" applyNumberFormat="1"/><xf numFmtId="10" applyNumberFormat="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>` },
  ]);
}

/* ---------- PowerPoint ---------- */
export const THEMES = {
  claddy: { bg: '12082E', title: 'FFFFFF', text: 'DCD3FF', accent: 'F5B93A' }, light: { bg: 'FFFFFF', title: '3B1A8F', text: '2A2540', accent: '8B3DF0' },
  ocean: { bg: '062A4A', title: 'FFFFFF', text: 'CFE8FA', accent: '35C8F5' }, sunset: { bg: 'FFF6EC', title: '8A2A1B', text: '4A2F28', accent: 'F07A2B' },
};
/** slides: [{ layout, title, body, body2, notes, picture: { data, ext, w, h } }] */
export function makePptx(title, slides, themeId) {
  const th = THEMES[themeId] || THEMES.claddy, IN = 914400, W = 12192000, H = 6858000;
  const NS = `xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="${REL}" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"`;
  const fill = (c) => `<a:solidFill><a:srgbClr val="${c}"/></a:solidFill>`;
  const box = (id, name, x, y, w, h, text, o = {}) => `<p:sp><p:nvSpPr><p:cNvPr id="${id}" name="${name}"/><p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm><a:off x="${Math.round(x * IN)}" y="${Math.round(y * IN)}"/><a:ext cx="${Math.round(w * IN)}" cy="${Math.round(h * IN)}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:noFill/></p:spPr><p:txBody><a:bodyPr wrap="square" anchor="${o.anchor || 't'}"><a:normAutofit/></a:bodyPr><a:lstStyle/>${(String(text || '').split('\n').filter((l, i, a) => l.trim() || a.length === 1)).map((l) => `<a:p><a:pPr algn="${o.align || 'l'}"${o.bullets ? ' marL="342900" indent="-342900"' : ''}><a:spcAft><a:spcPts val="${o.bullets ? 1000 : 0}"/></a:spcAft>${o.bullets ? `<a:buClr><a:srgbClr val="${th.accent}"/></a:buClr><a:buFont typeface="Arial"/><a:buChar char="•"/>` : '<a:buNone/>'}</a:pPr>${l.trim() ? `<a:r><a:rPr lang="en-GB" sz="${o.size * 100}"${o.bold ? ' b="1"' : ''}${o.italic ? ' i="1"' : ''} dirty="0">${fill(o.color || th.text)}<a:latin typeface="Calibri"/></a:rPr><a:t>${esc(l.replace(/^\s*[-•*]\s+/, ''))}</a:t></a:r>` : ''}</a:p>`).join('')}</p:txBody></p:sp>`;
  const bar = (id, x, y, w) => `<p:sp><p:nvSpPr><p:cNvPr id="${id}" name="Accent"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm><a:off x="${Math.round(x * IN)}" y="${Math.round(y * IN)}"/><a:ext cx="${Math.round(w * IN)}" cy="54864"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom>${fill(th.accent)}<a:ln><a:noFill/></a:ln></p:spPr></p:sp>`;
  const pic = (id, p, x, y, w, h) => { const k = Math.min(w / p.w, h / p.h), pw = p.w * k, ph = p.h * k; return `<p:pic><p:nvPicPr><p:cNvPr id="${id}" name="Picture"/><p:cNvPicPr><a:picLocks noChangeAspect="1"/></p:cNvPicPr><p:nvPr/></p:nvPicPr><p:blipFill><a:blip r:embed="rIdP"/><a:stretch><a:fillRect/></a:stretch></p:blipFill><p:spPr><a:xfrm><a:off x="${Math.round((x + (w - pw) / 2) * IN)}" y="${Math.round((y + (h - ph) / 2) * IN)}"/><a:ext cx="${Math.round(pw * IN)}" cy="${Math.round(ph * IN)}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr></p:pic>`; };
  const shape = (s) => {
    if (s.layout === 'title') return box(2, 'Title', 1, 2, 11.33, 1.7, s.title, { size: 48, bold: 1, color: th.title, align: 'ctr', anchor: 'b' }) + bar(3, 5.67, 3.9, 2) + box(4, 'Subtitle', 1.5, 4.15, 10.33, 1.5, s.body, { size: 24, align: 'ctr' });
    if (s.layout === 'quote') return box(2, 'Quote', 1.5, 1.6, 10.33, 3, s.title, { size: 36, italic: 1, color: th.title, align: 'ctr', anchor: 'ctr' }) + bar(3, 5.67, 4.85, 2) + box(4, 'Source', 1.5, 5.1, 10.33, 0.8, s.body, { size: 20, align: 'ctr' });
    const head = box(2, 'Title', 0.75, 0.45, 11.83, 1, s.title, { size: 34, bold: 1, color: th.title, anchor: 'b' }) + bar(3, 0.85, 1.55, 1.4);
    if (s.layout === 'two') return head + box(4, 'Left', 0.75, 1.95, 5.7, 4.8, s.body, { size: 20, bullets: 1 }) + box(5, 'Right', 6.88, 1.95, 5.7, 4.8, s.body2, { size: 20, bullets: 1 });
    if (s.layout === 'image') return head + box(4, 'Text', 0.75, 1.95, 5.2, 4.8, s.body, { size: 20, bullets: 1 }) + (s.picture ? pic(5, s.picture, 6.4, 1.9, 6.2, 4.85) : '');
    return head + box(4, 'Text', 0.75, 1.95, 11.83, 4.8, s.body, { size: 22, bullets: 1 });
  };
  const tree = (x) => `<p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/>${x}</p:spTree>`;
  const map = '<p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/>';
  const theme = `${X}<a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="Claddy"><a:themeElements><a:clrScheme name="Claddy"><a:dk1><a:srgbClr val="1A1033"/></a:dk1><a:lt1><a:srgbClr val="FFFFFF"/></a:lt1><a:dk2><a:srgbClr val="3B1A8F"/></a:dk2><a:lt2><a:srgbClr val="F1ECFF"/></a:lt2>${['8B3DF0', '3D6BF0', 'F5B93A', '35C8F5', '35D07F', 'F0568A'].map((c, i) => `<a:accent${i + 1}><a:srgbClr val="${c}"/></a:accent${i + 1}>`).join('')}<a:hlink><a:srgbClr val="3D6BF0"/></a:hlink><a:folHlink><a:srgbClr val="8B3DF0"/></a:folHlink></a:clrScheme><a:fontScheme name="Claddy"><a:majorFont><a:latin typeface="Calibri"/><a:ea typeface=""/><a:cs typeface=""/></a:majorFont><a:minorFont><a:latin typeface="Calibri"/><a:ea typeface=""/><a:cs typeface=""/></a:minorFont></a:fontScheme><a:fmtScheme name="Claddy"><a:fillStyleLst>${'<a:solidFill><a:schemeClr val="phClr"/></a:solidFill>'.repeat(3)}</a:fillStyleLst><a:lnStyleLst>${'<a:ln w="9525"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln>'.repeat(3)}</a:lnStyleLst><a:effectStyleLst>${'<a:effectStyle><a:effectLst/></a:effectStyle>'.repeat(3)}</a:effectStyleLst><a:bgFillStyleLst>${'<a:solidFill><a:schemeClr val="phClr"/></a:solidFill>'.repeat(3)}</a:bgFillStyleLst></a:fmtScheme></a:themeElements></a:theme>`;
  const notes = slides.some((s) => s.notes?.trim()), P = 'presentationml.', out = [], over = [['/ppt/presentation.xml', P + 'presentation.main'], ['/ppt/slideMasters/slideMaster1.xml', P + 'slideMaster'], ['/ppt/slideLayouts/slideLayout1.xml', P + 'slideLayout'], ['/ppt/theme/theme1.xml', 'theme']];
  if (notes) { over.push(['/ppt/notesMasters/notesMaster1.xml', P + 'notesMaster'], ['/ppt/theme/theme2.xml', 'theme']); }
  slides.forEach((s, i) => {
    const n = i + 1, r = [['rId1', 'slideLayout', '../slideLayouts/slideLayout1.xml']]; over.push([`/ppt/slides/slide${n}.xml`, P + 'slide']);
    if (s.layout === 'image' && s.picture) { r.push(['rIdP', 'image', `../media/image${n}.${s.picture.ext}`]); out.push({ name: `ppt/media/image${n}.${s.picture.ext}`, data: s.picture.data }); }
    if (s.notes?.trim()) {
      r.push(['rIdN', 'notesSlide', `../notesSlides/notesSlide${n}.xml`]); over.push([`/ppt/notesSlides/notesSlide${n}.xml`, P + 'notesSlide']);
      out.push({ name: `ppt/notesSlides/notesSlide${n}.xml`, data: `${X}<p:notes ${NS}><p:cSld>${tree(`<p:sp><p:nvSpPr><p:cNvPr id="2" name="Notes"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr><p:ph type="body" idx="1"/></p:nvPr></p:nvSpPr><p:spPr/><p:txBody><a:bodyPr/><a:lstStyle/>${s.notes.split('\n').map((l) => `<a:p><a:r><a:rPr lang="en-GB"/><a:t>${esc(l)}</a:t></a:r></a:p>`).join('')}</p:txBody></p:sp>`)}</p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:notes>` },
        { name: `ppt/notesSlides/_rels/notesSlide${n}.xml.rels`, data: rels([['rId1', 'notesMaster', '../notesMasters/notesMaster1.xml'], ['rId2', 'slide', `../slides/slide${n}.xml`]]) });
    }
    out.push({ name: `ppt/slides/slide${n}.xml`, data: `${X}<p:sld ${NS}><p:cSld><p:bg><p:bgPr>${fill(th.bg)}<a:effectLst/></p:bgPr></p:bg>${tree(shape(s))}</p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>` }, { name: `ppt/slides/_rels/slide${n}.xml.rels`, data: rels(r) });
  });
  const base = slides.length;
  return makeZip([
    { name: '[Content_Types].xml', data: types([['png', 'image/png'], ['jpg', 'image/jpeg'], ['jpeg', 'image/jpeg'], ['gif', 'image/gif']], over) },
    { name: '_rels/.rels', data: rels([['rId1', 'officeDocument', 'ppt/presentation.xml']]) },
    { name: 'ppt/presentation.xml', data: `${X}<p:presentation ${NS}><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rIdM"/></p:sldMasterIdLst>${notes ? '<p:notesMasterIdLst><p:notesMasterId r:id="rIdNM"/></p:notesMasterIdLst>' : ''}<p:sldIdLst>${slides.map((_, i) => `<p:sldId id="${256 + i}" r:id="rId${i + 1}"/>`).join('')}</p:sldIdLst><p:sldSz cx="${W}" cy="${H}"/><p:notesSz cx="${H}" cy="9144000"/></p:presentation>` },
    { name: 'ppt/_rels/presentation.xml.rels', data: rels([...slides.map((_, i) => [`rId${i + 1}`, 'slide', `slides/slide${i + 1}.xml`]), ['rIdM', 'slideMaster', 'slideMasters/slideMaster1.xml'], [`rId${base + 1}`, 'theme', 'theme/theme1.xml'], ...(notes ? [['rIdNM', 'notesMaster', 'notesMasters/notesMaster1.xml']] : [])]) },
    { name: 'ppt/slideMasters/slideMaster1.xml', data: `${X}<p:sldMaster ${NS}><p:cSld><p:bg><p:bgPr>${fill(th.bg)}<a:effectLst/></p:bgPr></p:bg>${tree('')}</p:cSld>${map}<p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst></p:sldMaster>` },
    { name: 'ppt/slideMasters/_rels/slideMaster1.xml.rels', data: rels([['rId1', 'slideLayout', '../slideLayouts/slideLayout1.xml'], ['rId2', 'theme', '../theme/theme1.xml']]) },
    { name: 'ppt/slideLayouts/slideLayout1.xml', data: `${X}<p:sldLayout ${NS} type="blank"><p:cSld name="Blank">${tree('')}</p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sldLayout>` },
    { name: 'ppt/slideLayouts/_rels/slideLayout1.xml.rels', data: rels([['rId1', 'slideMaster', '../slideMasters/slideMaster1.xml']]) },
    { name: 'ppt/theme/theme1.xml', data: theme },
    ...(notes ? [{ name: 'ppt/theme/theme2.xml', data: theme }, { name: 'ppt/notesMasters/notesMaster1.xml', data: `${X}<p:notesMaster ${NS}><p:cSld><p:bg><p:bgPr>${fill('FFFFFF')}<a:effectLst/></p:bgPr></p:bg>${tree('<p:sp><p:nvSpPr><p:cNvPr id="2" name="Notes"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr><p:ph type="body" idx="1"/></p:nvPr></p:nvSpPr><p:spPr><a:xfrm><a:off x="685800" y="4343400"/><a:ext cx="5486400" cy="4114800"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr><p:txBody><a:bodyPr/><a:lstStyle/><a:p><a:endParaRPr lang="en-GB"/></a:p></p:txBody></p:sp>')}</p:cSld>${map}</p:notesMaster>` }, { name: 'ppt/notesMasters/_rels/notesMaster1.xml.rels', data: rels([['rId1', 'theme', '../theme/theme2.xml']]) }] : []),
    ...out,
  ]);
}
/** Reads width and height from PNG, JPEG and GIF data. */
export function pictureInfo(b) {
  if (b.length > 24 && b.readUInt32BE(0) === 0x89504e47) return { ext: 'png', w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
  if (b.length > 10 && b.toString('latin1', 0, 3) === 'GIF') return { ext: 'gif', w: b.readUInt16LE(6), h: b.readUInt16LE(8) };
  if (b.length > 4 && b[0] === 0xff && b[1] === 0xd8) for (let i = 2; i + 9 < b.length;) { if (b[i] !== 0xff) { i++; continue; } const m = b[i + 1]; if (m >= 0xc0 && m <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(m)) return { ext: 'jpg', w: b.readUInt16BE(i + 7), h: b.readUInt16BE(i + 5) }; i += m === 0xff ? 1 : 2 + (m === 1 || (m >= 0xd0 && m <= 0xd9) ? 0 : b.readUInt16BE(i + 2)); }
  return null;
}
