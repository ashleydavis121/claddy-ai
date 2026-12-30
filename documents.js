import { api, assist, refreshMe } from '../api.js';
import { autosave, btn, busy, download, h, iconBtn, menu, needsAI, select, toast } from '../ui.js';
import { embedded } from '../online/env.js';
import { cleanHtml } from '../markdown.js';
import { askBox, createNew, library } from './library.js';
export default async function ({ id }) {
  if (!id) return library({ kind: 'document', route: 'documents', title: 'Documents', ic: 'doc', formats: [['docx', 'Word (.docx)'], ['html', 'web page (.html)'], ['md', 'Markdown (.md)'], ['txt', 'text (.txt)']], blurb: 'Letters, reports and notes that you can export to Word.', blank: () => ({ html: '' }) });
  const doc = id === 'new' ? await createNew('document', 'documents', { html: '' }) : await api('GET', '/items/' + id);
  const page = h('div', { class: 'paper md', contenteditable: 'true', role: 'textbox', 'aria-multiline': 'true', 'aria-label': 'Document text', 'data-ph': 'Start typing, or ask Claddy to write a first draft.', innerHTML: cleanHtml(doc.data.html || '') });
  const title = h('input', { class: 'titlein', value: doc.title, 'aria-label': 'Document name', maxlength: 120 }), words = h('span', { class: 'soft small' });
  const count = () => { const t = page.innerText.trim(); words.textContent = `${t ? t.split(/\s+/).length : 0} words`; page.classList.toggle('blank', !t && !page.querySelector('li,table,hr')); };
  const save = autosave(async () => { await api('PUT', '/items/' + doc.id, { title: title.value || 'Untitled document', data: { html: cleanHtml(page.innerHTML) } }); refreshMe(); });
  const cmd = (c, v) => { page.focus(); document.execCommand(c, false, v); count(); save.mark(); };
  title.oninput = save.mark; page.addEventListener('input', () => { count(); save.mark(); });
  page.addEventListener('paste', (e) => { const x = e.clipboardData.getData('text/html'); if (!x) return; e.preventDefault(); document.execCommand('insertHTML', false, cleanHtml(x)); });
  page.addEventListener('click', (e) => { const a = e.target.closest('a[href]'); if (a && (e.ctrlKey || e.metaKey)) window.open(a.href, '_blank', 'noopener'); });
  const tool = (label, ic, fn) => iconBtn(label, ic, fn, '', { onmousedown: (e) => e.preventDefault() }), style = select([['p', 'Normal text'], ['h1', 'Title'], ['h2', 'Heading'], ['h3', 'Small heading']], 'p', (v) => { cmd('formatBlock', v); }, { 'aria-label': 'Text style' });
  const table = () => cmd('insertHTML', `<table><tbody>${['th', 'td', 'td'].map((t) => `<tr>${`<${t}><br></${t}>`.repeat(3)}</tr>`).join('')}</tbody></table><p><br></p>`);
  const sel = () => { const n = getSelection().anchorNode, b = n && page.contains(n) && (n.nodeType === 1 ? n : n.parentElement).closest('h1,h2,h3'); style.value = b ? b.nodeName.toLowerCase() : 'p'; }; document.addEventListener('selectionchange', sel);
  const write = async (ask) => { const before = page.innerHTML, has = page.innerText.trim(), out = await assist('document', has ? `Here is the current document:\n${cleanHtml(before)}\n\nChange it as follows and return the whole updated document: ${ask}` : ask, { onText: (t) => { page.innerHTML = cleanHtml(t.replace(/^\s*```(?:html)?/, '').replace(/```\s*$/, '')); } }).catch((e) => { page.innerHTML = before; count(); throw e; });
    page.innerHTML = cleanHtml(out.replace(/^\s*```(?:html)?/, '').replace(/```\s*$/, '')); const h1 = page.querySelector('h1'); if (h1 && /^Untitled/.test(title.value)) title.value = h1.textContent.slice(0, 120); count(); save.mark(); toast('Draft ready', 'ok', ['Undo', () => { page.innerHTML = before; count(); save.mark(); }]); };
  const exp = btn('Download', 'download', () => menu(exp, [['Word (.docx)', 'doc', 'docx'], ['Web page (.html)', 'html', 'html'], ['Markdown (.md)', 'file', 'md'], ['Plain text (.txt)', 'filetext', 'txt']].map(([t, ic, f]) => [t, ic, busy(async () => { await save.flush(); await download(`/items/${doc.id}/export?format=${f}`); })])), 'go');
  count();
  return {
    title: 'Documents', cls: 'printable', el: h('div', { class: 'wrap' }, h('div', { class: 'row noprint' }, h('a', { class: 'btn small', href: '#/documents' }, 'All documents'), h('div', { class: 'grow' }, title), words, save.el, exp), h('div', { class: 'noprint stack' }, needsAI(), askBox('Ask Claddy to write or change this document, for example: a cover letter for a bakery job', 'Write it', write)),
      h('div', { class: 'panel docpanel' }, h('div', { class: 'toolbar noprint', role: 'toolbar', 'aria-label': 'Formatting' }, style, tool('Bold', 'bold', () => cmd('bold')), tool('Italic', 'italic', () => cmd('italic')), tool('Underline', 'underline', () => cmd('underline')), tool('Bullet list', 'ul', () => cmd('insertUnorderedList')), tool('Numbered list', 'ol', () => cmd('insertOrderedList')), tool('Quote', 'quote', () => cmd('formatBlock', 'blockquote')), tool('Table', 'table', table), tool('Undo', 'undo', () => cmd('undo')), !embedded && tool('Print or save as PDF', 'print', () => print())), page)),
    async destroy() { document.removeEventListener('selectionchange', sel); await save.stop(); },
  };
}
