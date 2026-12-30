// The list page shared by Documents, Spreadsheets and Presentations.
import { nav } from '../nav.js';
import { api, refreshMe } from '../api.js';
import { ago, askText, btn, busy, confirmBox, download, empty, go, h, icon, iconBtn, menu, oops } from '../ui.js';
export async function library({ kind, route, title, ic, formats, blurb, extra = [], blank }) {
  const list = h('div', { class: 'list' });
  const create = busy(async () => { const i = await api('POST', '/items', { kind, title: `Untitled ${kind}`, data: blank() }); refreshMe(); go(`#/${route}/${i.id}`); });
  async function load() {
    const l = await api('GET', '/items?kind=' + kind);
    list.replaceChildren(...(l.length ? l.map((i) => { const m = iconBtn(`Options for ${i.title}`, 'more', () => menu(m, [...formats.map(([f, t]) => [`Download ${t}`, 'download', () => download(`/items/${i.id}/export?format=${f}`).catch(oops)]), ['Rename', 'edit', async () => { const n = await askText('Rename', 'Name', i.title); if (n) { try { await api('PUT', '/items/' + i.id, { title: n }); await load(); } catch (e) { oops(e); } } }], ['Delete', 'trash', async () => { if (await confirmBox(`Delete this ${kind}?`, `"${i.title}" will be removed for good.`)) { try { await api('DELETE', '/items/' + i.id); refreshMe(); await load(); } catch (e) { oops(e); } } }, true]])); return h('div', { class: 'li' }, icon(ic), h('a', { class: 'grow trunc cover', href: `#/${route}/${i.id}` }, i.title), h('span', { class: 'soft small' }, ago(i.updated)), m); }) : [empty(blurb, btn(`New ${kind}`, 'plus', create, 'go'))]));
  }
  await load();
  return { title, el: h('div', { class: 'wrap' }, h('div', { class: 'row' }, h('p', { class: 'soft grow' }, blurb), ...extra, btn(`New ${kind}`, 'plus', create, 'go')), list) };
}
/** Creates a new item for "#/documents/new" and moves to it. */
export async function createNew(kind, route, data) { const i = await api('POST', '/items', { kind, title: `Untitled ${kind}`, data }); refreshMe(); nav.replace(`#/${route}/${i.id}`); return i; }
/** The "ask Claddy" box shown above each editor. */
export function askBox(placeholder, label, run) {
  const t = h('textarea', { rows: 2, placeholder, 'aria-label': placeholder }), b = btn(label, 'sparkle', busy(async () => { if (!t.value.trim()) return t.focus(); const was = b.lastChild; b.lastChild.replaceWith('Working…'); try { await run(t.value.trim()); t.value = ''; } finally { b.lastChild.replaceWith(was); } }), 'go');
  return h('div', { class: 'askbox' }, t, b);
}
export function parseJson(text) { const a = text.search(/[[{]/), z = Math.max(text.lastIndexOf('}'), text.lastIndexOf(']')); try { return JSON.parse(text.slice(a, z + 1)); } catch { throw Object.assign(new Error('The AI did not return something usable. Please try again, or describe it a little differently.'), { code: 'format' }); } }
