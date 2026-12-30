// Application frame: sidebar, top bar, bottom toolbar and navigation.
import { nav } from './nav.js';
import { api, onMe, refreshMe, setMe, store } from './api.js';
import { btn, bytes, go, h, icon, oops, toast } from './ui.js';

const P = (name) => () => import(`./pages/${name}.js`);
const ROUTES = {
  home: P('home'), chat: P('chat'), history: P('history'), models: P('models'), code: P('code'), images: P('images'), writing: P('writing'), analysis: P('analysis'), search: P('search'),
  projects: P('projects'), prompts: P('prompts'), documents: P('documents'), spreadsheets: P('spreadsheets'), presentations: P('presentations'), media: P('media'), agents: P('agents'), tools: P('tools'),
  settings: P('settings'), account: P('account'), pro: P('pro'), live: P('live'), files: P('files'), aitools: P('aitools'),
};
// [route, label, icon, group]. The AI Tools group opens to show the rest of the tools.
const NAV = [
  ['home', 'Home', 'home'], ['chat', 'New Chat', 'newchat'], ['history', 'Chat History', 'history'], ['projects', 'Projects', 'folder'], ['prompts', 'Saved Prompts', 'sparkle'], ['code', 'Code Assistant', 'code'],
  ['images', 'Image Maker', 'image'], ['analysis', 'File Analysis', 'filetext'], ['writing', 'Writing Assistant', 'pencil'], ['aitools', 'AI Tools', 'star', 'more'], ['settings', 'Settings', 'settings'], ['account', 'Account', 'account'],
];
const MORE = [['models', 'AI Models', 'bot'], ['search', 'Web Search', 'search'], ['documents', 'Documents', 'doc'], ['spreadsheets', 'Spreadsheets', 'sheet'], ['presentations', 'Presentations', 'slides'], ['media', 'Audio & Video Tools', 'video'], ['agents', 'AI Agents', 'agent'], ['tools', 'Custom Tools', 'tools']];
const app = document.getElementById('app');
const els = {};
let page = null, seq = 0;

function navLink([r, label, ic, group]) {
  const a = h('a', { href: '#/' + r, 'data-r': r }, icon(ic), label);
  if (r === 'chat') a.addEventListener('click', (e) => { if (nav.hash === '#/chat') { e.preventDefault(); show(); } });
  if (!group) return a;
  const sub = h('div', { class: 'sub', hidden: true }, MORE.map(navLink)), g = h('div', { class: 'group' }, a), tog = h('button', { type: 'button', class: 'tog', 'aria-expanded': 'false', 'aria-label': `Show ${label} menu` }, icon('chev'));
  els.openTools = (open) => { g.classList.toggle('open', open); tog.setAttribute('aria-expanded', open); sub.hidden = !open; };
  tog.onclick = () => els.openTools(sub.hidden); g.append(tog, sub); return g;
}
export async function saveSettings(settings) { setMe(await api('PATCH', '/me', { settings })); }
async function setModel(id) { try { await saveSettings({ model: id }); toast(`Now using ${store.me.models.find((m) => m.id === id)?.name}`); } catch (e) { oops(e); } }
export function setTheme(t, save = true) {
  document.documentElement.dataset.theme = t; try { localStorage.setItem('claddy-theme', t); } catch { /* fine */ }
  document.querySelector('meta[name=theme-color]').content = t === 'light' ? '#ffffff' : '#0a0420';
  els.sun?.setAttribute('aria-pressed', t === 'light'); els.moon?.setAttribute('aria-pressed', t === 'dark');
  if (save) saveSettings({ theme: t }).catch(oops);
}
export const fullscreen = (el) => { if (document.fullscreenElement) return document.exitFullscreen(); if (!el.requestFullscreen) return toast('Full screen is not available in this browser.', 'info'); return el.requestFullscreen().catch(() => toast('Your browser did not allow full screen.', 'info')); };

function build() {
  const round = (label, ic, fn, cls) => h('button', { type: 'button', class: 'round ' + cls, title: label, 'aria-label': label, onclick: fn }, icon(ic));
  const closeMenu = () => { app.firstChild.classList.remove('menuopen'); els.burger.setAttribute('aria-expanded', false); };
  els.burger = round('Open menu', 'menu', () => { const o = app.firstChild.classList.toggle('menuopen'); els.burger.setAttribute('aria-expanded', o); if (o) els.nav.querySelector('a').focus(); }, 'sq burger');
  els.sun = round('Light theme', 'sun', () => setTheme('light'), 'sun'); els.moon = round('Dark theme', 'moon', () => setTheme('dark'), 'moon');
  els.model = h('select', { 'aria-label': 'AI model', onchange: (e) => setModel(e.target.value) });
  els.title = h('h1', { tabindex: '-1' }); els.main = h('main', { class: 'main', id: 'main', tabindex: '-1' });
  els.nav = h('nav', { class: 'nav', 'aria-label': 'Tools' }, NAV.map(navLink));
  els.status = h('span', { role: 'status' }); els.projects = h('span'); els.prompts = h('span'); els.storage = h('span'); els.upgrade = h('span');
  const sep = () => h('i', { 'aria-hidden': 'true' });
  app.replaceChildren(h('div', { class: 'shell' },
    h('aside', { class: 'side', onclick: (e) => { if (e.target.closest('a')) closeMenu(); } },
      h('a', { class: 'brand', href: '#/home', 'aria-label': 'Claddy AI home' }, h('img', { src: './assets/img/claddy-head.webp', alt: '', width: 246, height: 240 }), h('span', {}, h('b', {}, 'Claddy ', h('em', {}, 'AI')))),
      h('hr'), els.nav,
      h('div', { class: 'procard' }, icon('crown'), h('strong', {}, 'Claddy AI Pro'), h('p', {}, 'Every tool, with no daily limits'), h('a', { class: 'gold', href: '#/pro' }, 'Upgrade to Pro'))),
    h('button', { class: 'shade', type: 'button', 'aria-label': 'Close menu', onclick: closeMenu }),
    h('header', { class: 'top' }, els.burger, icon('sparkle', 'spark'), els.title, h('div', { class: 'model' }, h('span', {}, icon('sparkle'), 'AI Model:'), els.model), els.sun, els.moon, round('Full screen', 'full', () => fullscreen(document.documentElement), 'sq')),
    els.main,
    h('footer', { class: 'foot' },
      h('a', { class: 'mini', href: '#/home', 'aria-label': 'Claddy AI home' }, h('img', { src: './assets/img/claddy-head.webp', alt: '', width: 246, height: 240 }), h('b', {}, 'Claddy AI')),
      els.status, sep(), h('a', { href: '#/projects' }, icon('db'), els.projects), sep(), h('a', { href: '#/prompts' }, icon('star'), els.prompts), sep(), h('a', { href: '#/files' }, icon('recent'), 'Recent Files'), sep(), h('a', { href: '#/files' }, icon('cloud'), els.storage), sep(), h('a', { class: 'gold', href: '#/pro' }, icon('crown'), els.upgrade))));
  addEventListener('keydown', (e) => { if (e.key === 'Escape') closeMenu(); });
}
function paint(me) {
  const want = me.user.settings.model, ready = me.models.filter((m) => m.ready), cur = ready.find((m) => m.id === want) || ready[0];
  els.model.replaceChildren(...me.models.map((m) => h('option', { value: m.id, selected: m === (cur || me.models[0]), disabled: !m.ready && ready.length > 0 }, m.name + (m.ready || !ready.length ? '' : ' - not set up'))));
  els.projects.textContent = `Projects (${me.counts.projects})`; els.prompts.textContent = `Saved Prompts (${me.counts.prompts})`; els.storage.textContent = `Storage: ${bytes(me.storage.used)} / ${bytes(me.storage.limit)}`; els.upgrade.textContent = 'Upgrade to Pro';
  document.documentElement.dataset.motion = me.user.settings.reduceMotion ? 'less' : '';
}
function online(ok) { if (els.status.dataset.ok === String(ok)) return; els.status.dataset.ok = ok; els.status.className = ok ? '' : 'off'; els.status.replaceChildren(h('span', { class: 'dot' }), ok ? 'Online' : 'Offline'); }

export async function show() {
  const my = ++seq, [r = '', id = '', extra = ''] = nav.hash.replace(/^#\/?/, '').split('?')[0].split('/'), name = ROUTES[r] ? r : 'home';
  const q = new URLSearchParams(nav.hash.split('?')[1] || '');
  for (const a of app.querySelectorAll('.nav a[data-r]')) { const on = a.dataset.r === name && !(name === 'chat' && id); a.classList.toggle('on', on); on ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'); }
  if (MORE.some(([x]) => x === name)) els.openTools(true);
  try { await page?.destroy?.(); } catch (e) { console.error(e); } page = null;
  document.querySelectorAll('dialog[open]').forEach((d) => d.close());
  document.querySelectorAll('.toast:has(button)').forEach((t) => t.remove()); // an Undo from the last page no longer applies
  try {
    const mod = await ROUTES[name](), p = await mod.default({ id, extra, q, me: store.me });
    if (my !== seq) return p.destroy?.();
    page = p; els.title.textContent = p.title; document.title = `${p.title} - Claddy AI`; els.main.className = 'main ' + (p.cls || ''); els.main.replaceChildren(p.el); els.main.scrollTop = 0; p.ready?.();
  } catch (e) {
    if (my !== seq) return; if (!e.status) console.error(e);
    els.title.textContent = 'Something went wrong'; els.main.className = 'main'; els.main.replaceChildren(h('div', { class: 'wrap' }, h('div', { class: 'empty' }, h('p', {}, e.message), h('div', { class: 'row' }, btn('Try again', 'retry', show), btn('Go home', 'home', () => go('#/home'))))));
  }
}
async function start() {
  let me; try { me = await api('GET', '/me'); } catch (e) { app.replaceChildren(h('div', { class: 'empty' }, h('p', {}, e.message), btn('Try again', 'retry', () => location.reload()))); return; }
  build(); onMe(paint); setMe(me);
  const saved = me.user.settings.theme; setTheme(saved === 'light' || saved === 'dark' ? saved : document.documentElement.dataset.theme, false);
  online(navigator.onLine); addEventListener('online', () => online(true)); addEventListener('offline', () => online(false));
  nav.onChange(show); addEventListener('focus', refreshMe);
  if (!me.durable) toast('This browser is not letting Claddy AI save your work. Leave private browsing, or download your work before you close the page.', 'bad');
  addEventListener('claddy-status', (e) => { let b = document.getElementById('aistatus'); if (!e.detail) return b?.remove(); if (!b) { b = h('div', { id: 'aistatus', class: 'toast', role: 'status' }); document.getElementById('toasts').append(b); } b.textContent = e.detail + '…'; });
  await show();
}
start();
