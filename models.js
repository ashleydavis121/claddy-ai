import { onMe, refreshMe, store } from '../api.js';
import { saveSettings } from '../app.js';
import { btn, busy, confirmBox, go, h, icon, oops, toast } from '../ui.js';
import { remove, start } from '../online/ai.js';
import { saved } from '../online/store.js';
let job = null; // a download carries on if you visit another page
export default async function () {
  const el = h('div', { class: 'wrap' }), bar = h('progress', { max: 1 }), msg = h('p', { class: 'small', role: 'status' });
  const get = (m) => async () => { if (job) return toast('One download at a time, please.', 'info'); job = { id: m.id, share: 0, text: 'Starting' }; draw(); try { await start(m.id, (p) => { Object.assign(job, p); tick(); }); await saved(); await saveSettings({ model: m.id }); toast(`${m.name} is ready. Say hello!`, 'ok', ['Chat', () => go('#/chat')]); } catch (e) { oops(e); } finally { job = null; refreshMe(); draw(); } };
  const tick = () => { if (!job) return; bar.value = job.share; msg.textContent = `${job.text} ${Math.round(job.share * 100)}%. Keep this tab open.`; };
  function draw() {
    const me = store.me, ready = me.models.filter((m) => m.ready), cur = ready.find((m) => m.id === me.user.settings.model) || ready[0];
    el.replaceChildren(h('div', { class: 'prohead' }, h('img', { src: './assets/img/claddy-avatar.webp', alt: '', width: 84 }), h('div', {}, h('h2', {}, "Claddy's own AI"), h('p', { class: 'soft' }, 'It runs on your own computer. No account, no fees, and your chats never leave this device. Each model needs one download, then it is kept for next time.'))),
      me.aiProblem ? h('div', { class: 'notice' }, icon('info'), h('div', {}, me.aiProblem, ' ', !me.embedded && h('a', { href: '#/settings' }, 'Connect your own server'))) : '',
      h('div', { class: 'cards big' }, me.models.map((m) => h('section', { class: 'panel stack mcard' + (m === cur ? ' cur' : '') }, h('div', { class: 'row' }, icon('bot', 'pic'), h('h2', { class: 'grow' }, m.name)), h('p', {}, m.about), m.kind === 'device' ? h('p', { class: 'soft small' }, `Download: ${m.size}. Needs: ${m.needs[0].toLowerCase()}${m.needs.slice(1)}.`) : h('p', { class: 'soft small' }, `Model: ${m.model || 'server default'}`),
        job?.id === m.id ? h('div', { class: 'stack tightg' }, bar, msg) : h('div', { class: 'row' }, m.ready ? h('span', { class: 'badge ok' }, 'Ready') : h('span', { class: 'badge no' }, 'Not downloaded'), h('span', { class: 'grow' }), m.kind === 'device' && !m.ready && btn('Download', 'download', get(m), 'go', { disabled: !!me.aiProblem || !!job }), m.ready && (m === cur ? h('strong', {}, 'In use') : btn('Use this', 'check', busy(async () => { await saveSettings({ model: m.id }); toast(`Now using ${m.name}`); }), 'go')), m.ready && m.kind === 'device' && btn('Remove', 'trash', async () => { if (await confirmBox('Remove this model?', 'It frees up space on this device. You can download it again later.', 'Remove')) { try { await remove(m.id); await saved(); refreshMe(); toast('Model removed'); } catch (e) { oops(e); } } }))))),
      h('p', { class: 'soft small' }, "Claddy's AI uses the open Qwen3 models (Apache 2.0 licence). Models this size are helpful but make more mistakes than the biggest AI services, so check important facts.")); tick();
  }
  draw(); const off = onMe(draw); return { title: 'AI Models', el, destroy: off };
}
