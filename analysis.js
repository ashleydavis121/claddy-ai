import { nav } from '../nav.js';
import { api, assist } from '../api.js';
import { btn, busy, bytes, copyText, download, empty, h, icon, iconBtn, needsAI, oops, pickAndUpload, toast } from '../ui.js';
import { richText } from '../chatpanel.js';
import { parseCsv, parseValue, showValue } from '../shared/formula.js';
const QS = ['Summarise this file', 'List the key points and any actions', 'What figures or dates matter most?', 'Is anything missing, unclear or inconsistent?'];
function tableFacts(rows) {
  const head = rows[0] || [], body = rows.slice(1).filter((r) => r.some((c) => String(c).trim()));
  const cols = head.map((n, i) => { const v = body.map((r) => parseValue(String(r[i] ?? ''))), nums = v.filter((x) => typeof x === 'number'), full = v.filter((x) => x !== '').length; return { n: String(n) || `Column ${i + 1}`, full, uniq: new Set(v.filter((x) => x !== '')).size, nums: nums.length && nums.length >= full * 0.8 ? nums : null }; });
  return h('div', { class: 'md' }, h('p', {}, `${body.length} rows and ${head.length} columns.`), h('div', { class: 'tbl' }, h('table', {}, h('thead', {}, h('tr', {}, ['Column', 'Filled', 'Different values', 'Lowest', 'Highest', 'Average', 'Total'].map((x) => h('th', {}, x)))), h('tbody', {}, cols.map((c) => { const s = c.nums?.reduce((a, b) => a + b, 0); return h('tr', {}, [c.n, c.full, c.uniq, ...(c.nums ? [c.nums.reduce((a, b) => Math.min(a, b)), c.nums.reduce((a, b) => Math.max(a, b)), +(s / c.nums.length).toFixed(2), s].map(showValue) : ['', '', '', ''])].map((x) => h('td', {}, String(x)))); })))));
}
export default async function ({ id }) {
  let file = null, ctl = null; const list = h('div', { class: 'list' }), main = h('section', { class: 'panel stack' }), all = await api('GET', '/files');
  const up = busy(async () => { const f = await pickAndUpload('.pdf,.docx,.xlsx,.pptx,.csv,.tsv,.txt,.md,.json,.html,.xml,.log,.rtf,image/*', true); if (f.length) { all.unshift(...f.reverse()); await open(f[0]); } });
  const drawList = () => list.replaceChildren(...all.slice(0, 40).map((f) => h('button', { type: 'button', class: 'li' + (f.id === file?.id ? ' on' : ''), onclick: () => open(f).catch(oops) }, icon(/^image/.test(f.mime) ? 'image' : 'file'), h('span', { class: 'grow trunc' }, f.name), h('span', { class: 'soft small' }, bytes(f.size)))));
  async function open(f) {
    file = f; ctl?.abort(); drawList(); nav.replace('#/analysis/' + f.id); main.replaceChildren(h('p', { class: 'soft typing' }, 'Reading the file'));
    const t = await api('GET', `/files/${f.id}/text`); if (file !== f) return; const words = t.text.trim() ? t.text.trim().split(/\s+/).length : 0, out = h('div', { class: 'result', 'aria-live': 'polite' }), q = h('input', { placeholder: 'Ask anything about this file', 'aria-label': 'Question about this file' });
    let facts = null; if (/\.(csv|tsv)$/i.test(f.name)) facts = tableFacts(parseCsv(t.text)); else if (/\.xlsx$/i.test(f.name)) { const s = t.text.split('\n\nSheet: ')[0].split('\n').slice(1).map((l) => l.split('\t')); facts = tableFacts(s); }
    const ask = async (text) => { ctl?.abort(); ctl = new AbortController(); out.replaceChildren(h('p', { class: 'soft typing' }, 'Claddy is reading your file')); try { const a = await assist('analysis', text, { attachments: [f.id], signal: ctl.signal, onText: (x) => out.replaceChildren(richText(x)) }); out.replaceChildren(richText(a), h('div', { class: 'row' }, btn('Copy answer', 'copy', () => copyText(a), 'small'))); } catch (e) { out.replaceChildren(); throw e; } };
    main.replaceChildren(h('div', { class: 'row tight' }, h('h2', { class: 'grow trunc' }, f.name), iconBtn('Download file', 'download', () => download(`/files/${f.id}/content`).catch(oops))), h('p', { class: 'soft small' }, [bytes(f.size), t.pages && `${t.pages} page${t.pages > 1 ? 's' : ''}`, words && `${words.toLocaleString()} words`, words && !facts && `about ${Math.max(1, Math.round(words / 220))} min to read`].filter(Boolean).join(', ')), t.note && h('p', { class: 'notice' }, icon('info'), t.note), /^image\/(png|jpeg|gif|webp)/.test(f.mime) && h('img', { class: 'bigpic', src: f.url, alt: f.name }), facts, t.text && h('details', {}, h('summary', {}, 'Show the text in this file'), h('pre', { class: 'plain' }, t.text.slice(0, 60000), t.length > 60000 ? '\n…' : '')),
      needsAI(), h('div', { class: 'row' }, QS.map((x) => btn(x, null, busy(() => ask(x)), 'small'))), h('form', { class: 'askbox', onsubmit: (e) => { e.preventDefault(); if (q.value.trim()) busy(() => ask(q.value.trim()))(); else q.focus(); } }, q, h('button', { class: 'btn go' }, icon('sparkle'), 'Ask')), out);
  }
  drawList(); const first = id && all.find((f) => f.id === id); if (id && !first) toast('That file was not found.', 'bad');
  if (first) await open(first); else main.replaceChildren(empty('Choose a file to analyse. Claddy reads PDF, Word, Excel, PowerPoint, CSV and text files, and can look at pictures.', btn('Upload a file', 'upload', up, 'go')));
  return { title: 'File Analysis', el: h('div', { class: 'wrap widew' }, h('div', { class: 'sidebyside' }, h('div', { class: 'stack' }, btn('Upload files', 'upload', up, 'go'), list), main)), destroy: () => ctl?.abort() };
}
