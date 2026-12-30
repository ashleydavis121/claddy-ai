import { store } from '../api.js';
import { h, icon } from '../ui.js';
export default async function () {
  const me = store.me, L = (t) => h('ul', { class: 'ticks' }, t.map((x) => h('li', {}, icon('check'), x)));
  return { title: 'Claddy AI Pro', el: h('div', { class: 'wrap' }, h('div', { class: 'prohead' }, icon('crown'), h('div', {}, h('h2', {}, 'Claddy AI Pro'), h('p', { class: 'soft' }, 'Every tool in this online version is already unlocked, with no daily limits.'))),
    h('div', { class: 'cards big' }, h('section', { class: 'panel stack plan' }, h('div', { class: 'row' }, h('h2', { class: 'grow' }, 'Claddy AI'), h('span', { class: 'badge ok' }, 'Your plan')), L(['Chat, writing, code and agents', 'Live Preview and all three delivery choices', 'Documents, spreadsheets and slides', 'No daily limits'])),
      h('section', { class: 'panel stack plan gold' }, h('h2', {}, 'Support Claddy AI Pro'), h('p', {}, me.proLink ? 'Upgrade to support Claddy AI and its future features.' : 'Payments are not switched on yet.'), me.proPrice && h('p', { class: 'price' }, me.proPrice), me.proLink ? h('a', { class: 'btn gold big', href: me.proLink, target: '_blank', rel: 'noopener' }, icon('crown'), 'Upgrade to Pro') : h('p', { class: 'soft small' }, 'The site owner can add a payment link in js/config.js.')))) };
}
