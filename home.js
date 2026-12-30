import { api, store } from '../api.js';
import { ago, go, h, icon } from '../ui.js';
import { toolCards } from './aitools.js';
import { chatPanel } from '../chatpanel.js';

export default async function () {
  const recent = await api('GET', '/recent'), u = store.me.user;
  // The home box starts a real chat: the message is handed to the chat page and sent there.
  const box = chatPanel({ placeholder: 'Ask Claddy AI anything...', ensureProject: undefined }), bar = box.el.querySelector('.compose');
  const start = (e) => { e?.preventDefault(); e?.stopImmediatePropagation(); const t = box.input.value.trim(); if (!t) return box.input.focus(); store.pending = { text: t, send: true }; go('#/chat'); };
  bar.querySelector('.sendb').addEventListener('click', start, true);
  box.input.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && u.settings.sendOnEnter !== false) start(e); }, true);
  bar.querySelector('[aria-label="Add files and more"]').addEventListener('click', (e) => { e.preventDefault(); e.stopImmediatePropagation(); store.pending = { text: box.input.value }; go('#/chat'); }, true);
  const PATH = { project: (r) => `#/live/${r.id}`, document: (r) => `#/documents/${r.id}`, spreadsheet: (r) => `#/spreadsheets/${r.id}`, presentation: (r) => `#/presentations/${r.id}`, file: () => '#/files' }, IC = { project: 'folder', document: 'doc', spreadsheet: 'sheet', presentation: 'slides', file: 'file' };
  return {
    title: u.name === 'Guest' ? 'Welcome to Claddy AI' : `Welcome back, ${u.name}`, destroy: box.destroy,
    el: h('div', { class: 'home' },
      h('div', { class: 'wrap' },
        h('div', { class: 'panel bannerbox' }, h('img', { class: 'banner', src: './assets/img/claddy-banner.webp', alt: 'Claddy AI, your smart AI assistant. Claddy the purple dragon gives a thumbs up beside a moonlit castle. Chat, create, code, analyse, write, explore.', width: 2021, height: 538 })),
        h('section', { class: 'panel homechat', 'aria-label': 'Chat with Claddy AI' },
          h('div', { class: 'chead' }, icon('sparkle', 'pic'), h('div', {}, h('h2', {}, 'Chat with Claddy AI'), h('p', { class: 'soft' }, 'What would you like to work on today?')), h('span', { class: 'autosave' }, icon('folder'), 'Projects save automatically'), h('a', { class: 'btn go', href: '#/live' }, icon('eye'), 'Open Live Preview')),
          h('div', { class: 'hello' }, h('img', { src: './assets/img/claddy-avatar.webp', alt: '', width: 40, height: 40 }), h('div', {}, h('strong', {}, 'Claddy AI'), h('p', {}, `Hello${u.name === 'Guest' ? '' : ' ' + u.name}! I'm Claddy AI. Tell me what you'd like to create, explore or work on today.`))),
          bar, h('p', { class: 'footnote' }, 'Your work is saved in this browser on this device. ', !store.me.services.ai && [store.me.aiProblem || "Claddy's AI needs one download before it can answer.", ' ', h('a', { href: '#/models' }, store.me.aiProblem ? 'See your options' : 'Set it up')])),
        h('section', {}, h('h2', {}, 'Your tools'), toolCards()),
        recent.length ? h('section', {}, h('h2', {}, 'Carry on where you left off'), h('div', { class: 'cards' }, recent.slice(0, 6).map((r) => h('a', { class: 'card', href: PATH[r.type](r) }, icon(IC[r.type]), h('span', { class: 'grow' }, h('strong', { class: 'trunc block' }, r.name), h('span', { class: 'soft small block' }, ago(r.updated))))))) : null)),
  };
}
