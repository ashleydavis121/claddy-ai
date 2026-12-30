import { api, refreshMe } from '../api.js';
import { ago, askText, btn, busy, bytes, confirmBox, download, empty, go, h, icon, iconBtn, menu, modal, oops, toast } from '../ui.js';
import { deliver } from '../deliver.js';
export default async function () {
  const grid = h('div', { class: 'cards big' }), templates = await api('GET', '/templates');
  const create = async () => { const name = h('input', { placeholder: 'For example: My shop', maxlength: 120 }); const d = modal('New project', [h('label', { class: 'field' }, h('span', {}, 'Project name'), name), h('p', { class: 'soft small', style: { margin: '14px 0 6px' } }, 'Choose how to begin'), h('div', { class: 'tpls' }, [...templates].reverse().map((t) => h('button', { type: 'button', class: 'tpl', onclick: busy(async () => { const p = await api('POST', '/projects', { name: name.value.trim() || t.name, template: t.id }); d.close(); refreshMe(); go('#/live/' + p.id); }) }, h('span', { class: 'sw', style: { background: `linear-gradient(120deg, ${t.colours.join(', ')})` } }), h('strong', {}, t.name), h('span', { class: 'soft small' }, t.about))))], { wide: true }); };
  const act = (fn, msg) => async () => { try { if ((await fn()) === false) return; refreshMe(); await load(); if (msg) toast(msg); } catch (e) { oops(e); } };
  async function load() {
    const l = await api('GET', '/projects');
    grid.replaceChildren(...(l.length ? l.map((p) => { const m = iconBtn(`Options for ${p.name}`, 'more', () => menu(m, [
      ['Rename', 'edit', act(async () => { const n = await askText('Rename project', 'Project name', p.name); if (!n) return false; await api('PATCH', '/projects/' + p.id, { name: n }); })],
      ['Make a copy', 'copy', act(() => api('POST', `/projects/${p.id}/duplicate`), 'Copy made')], ['Download ZIP', 'zip', () => download(`/projects/${p.id}/download/zip`).catch(oops)],
      ['Delete', 'trash', act(async () => { if (!(await confirmBox('Delete this project?', `"${p.name}", its versions and its private links will be removed for good.`))) return false; await api('DELETE', '/projects/' + p.id); }, 'Project deleted'), true]]));
      return h('article', { class: 'panel stack' }, h('div', { class: 'row tight' }, icon('folder', 'pic'), h('h2', { class: 'grow trunc' }, p.name), m), h('p', { class: 'soft small' }, `${p.files} file${p.files === 1 ? '' : 's'}, ${bytes(p.size)}. Changed ${ago(p.updated)}.${p.links ? ` ${p.links} private link${p.links > 1 ? 's' : ''} on.` : ''}`), h('div', { class: 'row' }, h('a', { class: 'btn go small', href: '#/live/' + p.id }, icon('eye'), 'Open'), btn('Deliver', 'package', () => deliver(p), 'small'))); })
      : [empty('You have no projects yet. Build a website or app and it will be saved here.', btn('New project', 'plus', create, 'go'))]));
  }
  await load();
  return { title: 'Projects', el: h('div', { class: 'wrap' }, h('div', { class: 'row' }, h('p', { class: 'soft grow' }, 'Everything is saved as you work, so you can close the browser and come back.'), btn('New project', 'plus', create, 'go')), grid) };
}
