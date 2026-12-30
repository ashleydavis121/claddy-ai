// The three ways to receive a finished project: download, Live Preview, or a private link.
import { nav } from './nav.js';
import { api } from './api.js';
import { btn, busy, bytes, copyText, download, field, go, h, icon, modal, oops, select } from './ui.js';
import { embedded } from './online/env.js';

/** Shows the three choices for a project. */
export async function deliver(proj) {
  let chk; try { chk = await api('GET', `/projects/${proj.id}/download/check`); } catch (e) { return oops(e); }
  const inLive = nav.hash.startsWith('#/live/' + proj.id), out = h('div', { class: 'stack' });
  const pw = h('input', { type: 'text', placeholder: 'At least 6 characters', autocomplete: 'off' }), pwRow = field('Password', pw), warn = h('p', { class: 'small soft', hidden: true }, 'Anyone who gets this link will be able to open the project.'); let locked = true, hours = '0';
  const make = busy(async () => { const r = await api('POST', `/projects/${proj.id}/link`, { locked, password: pw.value, hours: +hours }); out.replaceChildren(h('h3', {}, 'Your private link'), h('div', { class: 'askbox' }, h('input', { value: r.url, readonly: true, 'aria-label': 'Private link', onfocus: (e) => e.target.select() }), btn('Copy', 'copy', () => copyText(r.url), 'go'), h('a', { class: 'btn', href: r.url, target: '_blank', rel: 'noopener' }, 'Open')), h('p', { class: 'small soft' }, `${locked ? 'Send the password separately. ' : ''}The project travels inside the link, so nothing is stored online. That also means a link cannot be changed or taken back once you have shared it.${r.length > 8000 ? ' This one is long: some messaging apps may cut it short, so check that it opens.' : ''}`)); });
  const d = modal(`Deliver "${proj.name}"`, [
    !chk.files && h('div', { class: 'notice' }, icon('info'), 'This project is empty. Build something first, then come back here.'),
    h('div', { class: 'ways' },
      h('section', { class: 'way' }, icon('download', 'pic'), h('h3', {}, 'Download the files'), h('p', { class: 'soft small' }, `${chk.files} file${chk.files === 1 ? '' : 's'}${chk.size ? `, ${bytes(chk.size)}` : ''}. The files are yours to keep and host anywhere.`),
        btn('Single HTML file', 'html', busy(() => download(`/projects/${proj.id}/download/html`)), '', { disabled: !chk.single }), btn('ZIP with all files', 'zip', busy(() => download(`/projects/${proj.id}/download/zip`)), 'go', { disabled: !chk.files }),
        chk.warnings?.length ? h('ul', { class: 'small soft warns' }, chk.warnings.map((w) => h('li', {}, w))) : null),
      h('section', { class: 'way' }, icon('eye', 'pic'), h('h3', {}, 'Live Preview'), h('p', { class: 'soft small' }, 'Open the finished project beside the chat and keep asking for improvements.'), btn(inLive ? 'Keep improving' : 'Open Live Preview', 'eye', () => { d.close(); if (!inLive) go('#/live/' + proj.id); }, 'go')),
      h('section', { class: 'way' }, icon('link', 'pic'), h('h3', {}, 'Private browser link'), h('p', { class: 'soft small' }, 'A link that opens the finished project in any browser.'),
        embedded ? h('p', { class: 'notice small' }, 'Private links switch on once Claddy AI is on your own web address.') : [field('Who can open it', select([['pw', 'People with the link and password'], ['link', 'Anyone with the link']], 'pw', (v) => { locked = v === 'pw'; pwRow.hidden = !locked; warn.hidden = locked; })), pwRow, warn, field('Stops opening', select([['0', 'Never'], ['1', 'After 1 hour'], ['24', 'After 1 day'], ['168', 'After 7 days'], ['720', 'After 30 days']], hours, (v) => { hours = v; }))], btn('Create private link', 'lock', make, 'go', { disabled: embedded || !chk.single }))),
    out], { wide: true });
}
