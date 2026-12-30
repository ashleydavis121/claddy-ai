import { api, setMe, store } from '../api.js';
import { btn, busy, bytes, field, h, modal, toast } from '../ui.js';
export default async function () {
  const me = store.me, name = h('input', { value: me.user.name === 'Guest' ? '' : me.user.name, maxlength: 80, placeholder: 'Your name', autocomplete: 'name' });
  const wipe = () => { const w = h('input', { placeholder: 'DELETE' }), d = modal('Delete everything?', h('div', { class: 'stack' }, h('p', {}, 'Your chats, projects, documents and files will be removed from this browser for good. Download a backup first if you may want them.'), field('Type DELETE to confirm', w), h('div', { class: 'dfoot' }, btn('Cancel', null, () => d.close()), btn('Delete everything', 'trash', busy(async () => { if (w.value.trim() !== 'DELETE') return toast('Type DELETE to confirm.', 'info'); await api('POST', '/wipe'); setMe(await api('GET', '/me')); d.close(); location.reload(); }), 'bad')))); };
  return { title: 'Account', el: h('div', { class: 'wrap narrow' },
    h('section', { class: 'panel stack' }, h('h2', {}, 'Your profile'), h('p', { class: 'soft' }, 'No sign-up is needed. Your profile and work live in this browser, on this device.'), field('Name', name, 'Claddy uses this to greet you.'), h('div', {}, btn('Save name', 'save', busy(async () => { setMe(await api('PATCH', '/me', { name: name.value || 'Guest' })); toast('Saved'); }), 'go'))),
    h('section', { class: 'panel stack' }, h('h2', {}, 'Storage'), h('p', {}, `${bytes(me.storage.used)} of ${bytes(me.storage.limit)} used`), h('progress', { max: me.storage.limit, value: me.storage.used, 'aria-label': 'Storage used' }), h('p', { class: 'soft' }, 'To move to another device, download a backup in ', h('a', { href: '#/settings' }, 'Settings'), ' and restore it there.')),
    h('section', { class: 'panel stack' }, h('h2', {}, 'Delete everything'), h('div', {}, btn('Delete my work', 'trash', wipe, 'bad')))) };
}
