import { api, refreshMe, store } from '../api.js';
import { ago, askText, btn, busy, bytes, confirmBox, download, empty, go, h, icon, iconBtn, menu, oops, pickAndUpload, toast } from '../ui.js';
export default async function () {
  const list = h('div', { class: 'list' }), T = { project: ['folder', '#/live/', 'Project'], document: ['doc', '#/documents/', 'Document'], spreadsheet: ['sheet', '#/spreadsheets/', 'Spreadsheet'], presentation: ['slides', '#/presentations/', 'Presentation'], file: ['file', '', 'File'] };
  const bar = h('progress', { max: 100 }), text = h('span', { class: 'soft small' });
  async function load() {
    const r = await api('GET', '/recent'), me = store.me; bar.value = (me.storage.used / me.storage.limit) * 100; text.textContent = `${bytes(me.storage.used)} of ${bytes(me.storage.limit)} used`;
    list.replaceChildren(...(r.length ? r.map((f) => { const [ic, path, name] = T[f.type]; if (f.type !== 'file') return h('div', { class: 'li' }, icon(ic), h('a', { class: 'grow trunc cover', href: path + f.id }, f.name), h('span', { class: 'badge' }, name), h('span', { class: 'soft small' }, ago(f.updated)));
      const m = iconBtn(`Options for ${f.name}`, 'more', () => menu(m, [
        ['Ask Claddy about it', 'chat', () => { store.pending = { files: [f] }; go('#/chat'); }], ['Open in File Analysis', 'filetext', () => go('#/analysis/' + f.id)], ['Download', 'download', () => download(`/files/${f.id}/content`).catch(oops)],
        ['Rename', 'edit', async () => { const n = await askText('Rename file', 'File name', f.name); if (n) { try { await api('PATCH', '/files/' + f.id, { name: n }); await load(); } catch (e) { oops(e); } } }],
        ['Delete', 'trash', async () => { if (await confirmBox('Delete this file?', `"${f.name}" will be removed for good.`)) { try { await api('DELETE', '/files/' + f.id); refreshMe(); await load(); } catch (e) { oops(e); } } }, true]]));
      return h('div', { class: 'li' }, /^image\/(png|jpeg|gif|webp)/.test(f.mime) ? h('img', { class: 'thumb', src: f.url, alt: '', loading: 'lazy' }) : icon(ic), h('a', { class: 'grow trunc cover', href: '#/analysis/' + f.id }, f.name), h('span', { class: 'soft small' }, bytes(f.size)), h('span', { class: 'soft small' }, ago(f.updated)), m); }) : [empty('Files, projects and documents you work on will be listed here.')]));
  }
  await load();
  return { title: 'Recent Files', el: h('div', { class: 'wrap' }, h('div', { class: 'row' }, h('div', { class: 'grow stack tightg' }, text, bar), btn('Upload files', 'upload', busy(async () => { const f = await pickAndUpload('', true); if (f.length) { toast(`${f.length} file${f.length > 1 ? 's' : ''} uploaded`); await load(); } }), 'go')), list) };
}
