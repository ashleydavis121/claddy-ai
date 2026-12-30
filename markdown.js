// Turns the AI's Markdown into safe HTML. Everything is escaped first, so answers can never run code in the page.
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
function inline(s) {
  const keep = [], hold = (x) => `\u0001${keep.push(x) - 1}\u0002`;
  s = s.replace(/[\u0001\u0002]/g, '').replace(/(`+)([\s\S]*?[^`])\1(?!`)/g, (_, _t, c) => hold(`<code>${esc(c.trim())}</code>`));
  s = esc(s);
  s = s.replace(/!?\[([^\]\n]+)\]\((https?:\/\/[^\s)]+|mailto:[^\s)]+)(?:\s+&quot;.*?&quot;)?\)/g, (_, t, u) => hold(`<a href="${u}" target="_blank" rel="noopener noreferrer">${t}</a>`));
  s = s.replace(/(^|[\s(])(https?:\/\/[^\s<>\u0001)]+[^\s<>\u0001).,;:!?])/g, (_, a, u) => a + hold(`<a href="${u}" target="_blank" rel="noopener noreferrer">${u}</a>`));
  s = s.replace(/\*\*(?=\S)([\s\S]+?)(?<=\S)\*\*/g, '<strong>$1</strong>').replace(/__(?=\S)([\s\S]+?)(?<=\S)__/g, '<strong>$1</strong>').replace(/(^|[^*\w])\*(?=[^\s*])([^*]+?)(?<=\S)\*(?!\*)/g, '$1<em>$2</em>').replace(/(^|[^\w])_(?=\S)([^_]+?)(?<=\S)_(?!\w)/g, '$1<em>$2</em>').replace(/~~(.+?)~~/g, '<del>$1</del>');
  for (let i = 0; i < 3; i++) s = s.replace(/\u0001(\d+)\u0002/g, (_, n) => keep[+n]);
  return s;
}
function list(lines) {
  const indent = lines[0].match(/^\s*/)[0].length, ordered = /^\s*\d/.test(lines[0]), items = [];
  for (const l of lines) { const m = l.match(/^(\s*)(?:[-*+]|\d+[.)])\s+(.*)$/); if (m && m[1].length <= indent + 1) items.push({ t: m[2], sub: [] }); else items.at(-1).sub.push(l); }
  const start = ordered ? +lines[0].match(/\d+/)[0] : 1;
  return `<${ordered ? `ol${start > 1 ? ` start="${start}"` : ''}` : 'ul'}>${items.map((i) => { const task = i.t.match(/^\[([ xX])\]\s+(.*)/); return `<li>${task ? (task[1] === ' ' ? '☐ ' : '☑ ') + inline(task[2]) : inline(i.t)}${i.sub.some((x) => x.trim()) ? blocks(dedent(i.sub)) : ''}</li>`; }).join('')}</${ordered ? 'ol' : 'ul'}>`;
}
const dedent = (ls) => { const n = Math.min(...ls.filter((l) => l.trim()).map((l) => l.match(/^\s*/)[0].length)); return ls.map((l) => l.slice(n)); };
const LIST = /^\s*(?:[-*+]|\d+[.)])\s+/, cells = (l) => l.trim().replace(/^\||\|$/g, '').split(/(?<!\\)\|/).map((c) => c.trim().replace(/\\\|/g, '|'));
function blocks(ls) {
  let out = '', i = 0;
  while (i < ls.length) {
    const l = ls[i]; let m;
    if (!l.trim()) { i++; continue; }
    if ((m = l.match(/^\s*(`{3,}|~{3,})\s*([\w+#.-]*)/))) { const body = []; i++; while (i < ls.length && !ls[i].trim().startsWith(m[1])) body.push(ls[i++]); i++; out += `<div class="code"><div><span>${esc(m[2] || 'text')}</span></div><pre><code data-lang="${esc(m[2])}">${esc(body.join('\n'))}</code></pre></div>`; continue; }
    if ((m = l.match(/^(#{1,6})\s+(.*?)\s*#*$/))) { const n = Math.min(4, m[1].length); out += `<h${n}>${inline(m[2])}</h${n}>`; i++; continue; }
    if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(l)) { out += '<hr>'; i++; continue; }
    if (/^\s*>/.test(l)) { const b = []; while (i < ls.length && /^\s*>/.test(ls[i])) b.push(ls[i++].replace(/^\s*>\s?/, '')); out += `<blockquote>${blocks(b)}</blockquote>`; continue; }
    if (l.includes('|') && /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/.test(ls[i + 1] || '') && ls[i + 1].includes('-')) { const hd = cells(l); i += 2; let b = ''; while (i < ls.length && ls[i].includes('|') && ls[i].trim()) { const c = cells(ls[i++]); b += `<tr>${hd.map((_, k) => `<td>${inline(c[k] || '')}</td>`).join('')}</tr>`; } out += `<div class="tbl"><table><thead><tr>${hd.map((c) => `<th>${inline(c)}</th>`).join('')}</tr></thead><tbody>${b}</tbody></table></div>`; continue; }
    if (LIST.test(l)) { const b = [], ord = /^\s*\d/.test(l), ind = l.match(/^\s*/)[0].length; while (i < ls.length) { const x = ls[i]; if (!x.trim()) { if (LIST.test(ls[i + 1] || '') || /^\s{2,}\S/.test(ls[i + 1] || '')) { b.push(''); i++; continue; } break; } if (LIST.test(x) && x.match(/^\s*/)[0].length <= ind && /^\s*\d/.test(x) !== ord) break; if (!LIST.test(x) && !/^\s{2,}/.test(x)) break; b.push(x); i++; } out += list(b); continue; }
    const p = [l]; i++; while (i < ls.length && ls[i].trim() && !/^\s*(#{1,6}\s|>|`{3}|~{3})/.test(ls[i]) && !LIST.test(ls[i])) p.push(ls[i++]);
    out += `<p>${p.map((x) => inline(x.trimStart())).join('<br>')}</p>`;
  }
  return out;
}
export const md = (s) => blocks(String(s).replace(/\r\n?/g, '\n').replace(/\t/g, '    ').split('\n'));

const OK = new Set('H1 H2 H3 H4 P UL OL LI STRONG B EM I U S DEL A BLOCKQUOTE TABLE THEAD TBODY TR TH TD HR BR CODE PRE DIV SPAN'.split(' '));
/** Cleans document HTML so that only simple formatting remains. */
export function cleanHtml(html) {
  const doc = new DOMParser().parseFromString(String(html), 'text/html');
  const walk = (n) => { for (const c of [...n.childNodes]) { if (c.nodeType === 3) continue; if (c.nodeType !== 1 || ['SCRIPT', 'STYLE', 'IFRAME', 'OBJECT', 'TEMPLATE', 'SVG', 'MATH', 'TITLE'].includes(c.nodeName.toUpperCase())) { c.remove(); continue; } walk(c); if (!OK.has(c.nodeName)) { c.replaceWith(...c.childNodes); continue; } for (const a of [...c.attributes]) if (!(c.nodeName === 'A' && a.name === 'href' && /^(https?:|mailto:)/i.test(a.value))) c.removeAttribute(a.name); } };
  walk(doc.body); return doc.body.innerHTML;
}
