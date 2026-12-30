// Small building blocks shared by every page.
import { nav } from './nav.js';
import { api, store, upload } from './api.js';
import { mimeOf } from './online/common.js';
import { embedded, feature } from './online/env.js';

const SVG = 'http://www.w3.org/2000/svg';
export function icon(name, cls = '') {
  const s = document.createElementNS(SVG, 'svg'), u = document.createElementNS(SVG, 'use');
  s.setAttribute('class', `i ${cls}`.trim()); s.setAttribute('aria-hidden', 'true'); u.setAttribute('href', `#i-${name}`); s.append(u); return s;
}
/** h('button', { class: 'btn', onclick }, icon('x'), 'Text') - text is always escaped. */
export function h(tag, props, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k === 'class') e.className = v; else if (k === 'style' && typeof v === 'object') Object.assign(e.style, v);
    else if (['value', 'checked', 'selected', 'disabled', 'innerHTML', 'srcObject'].includes(k)) e[k] = v; else e.setAttribute(k, v === true ? '' : v);
  }
  e.append(...kids.flat(5).filter((x) => x !== null && x !== undefined && x !== false)); return e;
}
export const btn = (label, ic, onclick, cls = '', props = {}) => h('button', { type: 'button', class: `btn ${cls}`, onclick, ...props }, ic && icon(ic), label);
export const iconBtn = (label, ic, onclick, cls = '', props = {}) => h('button', { type: 'button', class: `ib ${cls}`, title: label, 'aria-label': label, onclick, ...props }, icon(ic));
export const field = (label, input, hint) => h('label', { class: 'field' }, h('span', {}, label), input, hint && h('small', { class: 'soft' }, hint));
export const select = (opts, value, onchange, props = {}) => h('select', { onchange: onchange && ((e) => onchange(e.target.value)), ...props }, opts.map((o) => { const [v, t] = Array.isArray(o) ? o : [o, o]; return h('option', { value: v, selected: v === value }, t); }));
export function seg(opts, value, onpick, label = 'View') {
  const el = h('div', { class: 'seg', role: 'group', 'aria-label': label }, opts.map(([v, t, ic]) => h('button', { type: 'button', 'data-v': v, 'aria-pressed': String(v === value), onclick: () => { el.set(v); onpick(v); } }, ic && icon(ic), h('span', {}, t))));
  el.set = (v) => { for (const b of el.children) b.setAttribute('aria-pressed', String(b.dataset.v === v)); }; return el;
}
export const bytes = (n) => (n < 1024 ? `${n} B` : n < 1048576 ? `${Math.round(n / 1024)} KB` : n < 1073741824 ? `${+(n / 1048576).toFixed(1)} MB` : `${+(n / 1073741824).toFixed(1)} GB`);
export const ago = (t) => { const s = (Date.now() - t) / 1000; return s < 60 ? 'just now' : s < 3600 ? `${Math.floor(s / 60)} min ago` : s < 86400 ? `${Math.floor(s / 3600)} h ago` : s < 604800 ? `${Math.floor(s / 86400)} d ago` : new Date(t).toLocaleDateString(); };

export function toast(msg, kind = 'ok', action) {
  const t = h('div', { class: `toast ${kind}` }, icon(kind === 'bad' ? 'alert' : kind === 'info' ? 'info' : 'check'), h('span', { class: 'grow' }, msg), action && btn(action[0], null, () => { t.remove(); action[1](); }, 'small'));
  document.getElementById('toasts').append(t); setTimeout(() => t.remove(), action ? 9000 : kind === 'bad' ? 7000 : 3500);
}
export const oops = (e) => { if (e?.name === 'AbortError') return; if (!e?.code && !e?.status) console.error(e); toast(e?.message || 'Something went wrong.', 'bad'); };
/** Wraps an async click handler: disables the button while working and shows any problem. */
export const busy = (fn) => async (e) => { const b = e?.currentTarget; if (b) b.disabled = true; try { return await fn(e); } catch (x) { oops(x); } finally { if (b) b.disabled = false; } };

export function modal(title, body, { wide, onclose } = {}) {
  const d = h('dialog', { class: wide ? 'wide' : '', 'aria-label': title }, h('div', { class: 'dhead' }, h('h2', {}, title), iconBtn('Close', 'x', () => d.close())), h('div', { class: 'dbody' }, body));
  d.addEventListener('close', () => { d.remove(); onclose?.(); }); d.addEventListener('mousedown', (e) => { if (e.target === d) { const r = d.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) d.close(); } });
  document.body.append(d); d.showModal(); return d;
}
export const confirmBox = (title, text, yes = 'Delete', danger = true) => new Promise((ok) => { let r = false; const d = modal(title, [h('p', { class: 'soft' }, text), h('div', { class: 'dfoot' }, btn('Cancel', null, () => d.close()), btn(yes, null, () => { r = true; d.close(); }, danger ? 'bad' : 'go'))], { onclose: () => ok(r) }); });
export const askText = (title, label, value = '', yes = 'Save', props = {}) => new Promise((ok) => {
  let r = null; const i = h('input', { value, maxlength: 200, ...props });
  const d = modal(title, h('form', { onsubmit: (e) => { e.preventDefault(); if (i.value.trim()) { r = i.value.trim(); d.close(); } } }, field(label, i), h('div', { class: 'dfoot' }, btn('Cancel', null, () => d.close()), h('button', { class: 'btn go' }, yes))), { onclose: () => ok(r) }); i.focus(); i.select();
});
export function menu(anchor, items) {
  document.querySelector('.menu')?.remove(); const a = document.activeElement;
  const m = h('div', { class: 'menu', role: 'menu' }, items.filter(Boolean).map(([t, ic, fn, danger]) => h('button', { type: 'button', role: 'menuitem', class: danger ? 'danger' : '', onclick: () => { close(); fn(); } }, icon(ic), t)));
  const close = () => { m.remove(); removeEventListener('pointerdown', out, true); removeEventListener('keydown', key, true); if (a?.isConnected) a.focus(); };
  const out = (e) => { if (!m.contains(e.target)) { e.preventDefault(); close(); } };
  const key = (e) => { const b = [...m.children], i = b.indexOf(document.activeElement); if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); } if (e.key === 'ArrowDown') { e.preventDefault(); b[(i + 1) % b.length].focus(); } if (e.key === 'ArrowUp') { e.preventDefault(); b[(i - 1 + b.length) % b.length].focus(); } };
  (anchor.closest('dialog') || document.body).append(m); const r = anchor.getBoundingClientRect(), w = m.offsetWidth, ht = m.offsetHeight;
  m.style.left = Math.max(8, Math.min(r.left, innerWidth - w - 8)) + 'px'; m.style.top = Math.max(8, r.bottom + ht + 6 > innerHeight ? r.top - ht - 6 : r.bottom + 6) + 'px';
  addEventListener('pointerdown', out, true); addEventListener('keydown', key, true); m.firstChild.focus();
}
export const copyText = async (t) => { try { await navigator.clipboard.writeText(t); } catch { const a = h('textarea', { value: t, style: { position: 'fixed', opacity: 0 } }); (document.querySelector('dialog[open]') || document.body).append(a); a.select(); document.execCommand('copy'); a.remove(); } toast('Copied'); };
/** Saves a file to the visitor's device. */
export async function saveBlob(blob, name) {
  if (embedded) { const d = await feature('downloads'); if (!d) return toast('Downloads are not available in this preview page.', 'bad'); try { await d.save({ filename: name, data: blob }); } catch (e) { if (!/declin|cancel|denied/i.test(`${e?.code} ${e?.message}`)) toast('That file could not be saved here.', 'bad'); } return; }
  const u = URL.createObjectURL(blob), a = h('a', { href: u, download: name }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 30000);
}
/** Creates a file in the browser and downloads it. */
export async function download(path) { const { name, data } = await api('GET', path); await saveBlob(data instanceof Blob ? data : new Blob([data], { type: mimeOf(name) }), name); }
export const pickFiles = (accept = '', multiple = false) => new Promise((ok) => { const i = h('input', { type: 'file', accept, multiple }); i.onchange = () => ok([...i.files]); i.addEventListener('cancel', () => ok([])); i.click(); });
export const pickAndUpload = async (accept, multiple, source) => { const out = []; for (const f of await pickFiles(accept, multiple)) out.push(await upload(f, source)); return out; };
export const go = (hash) => { nav.go(hash); };
export const empty = (text, ...actions) => h('div', { class: 'empty' }, h('img', { src: './assets/img/claddy-avatar.webp', alt: '' }), h('p', {}, text), actions.length ? h('div', { class: 'row' }, actions) : null);
export const debounce = (fn, ms) => { let t; const f = (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; f.cancel = () => clearTimeout(t); return f; };

/** Explains honestly what is missing when the AI is not set up. */
export const needsAI = () => { const m = store.me; if (!m || m.services.ai) return null; return h('div', { class: 'notice' }, icon('info'), h('div', {}, h('strong', {}, m.aiProblem ? "Claddy's AI cannot run here." : "Claddy's own AI is not set up on this device yet."), h('p', { class: 'small soft' }, m.aiProblem || 'It is free, private and runs on your own computer. It needs one download.', ' ', h('a', { href: '#/models' }, m.aiProblem ? 'See your options' : 'Set it up')))); };
/** Autosave with a visible status. Returns { mark, flush, el }. */
export function autosave(saveFn) {
  const el = h('span', { class: 'soft small', role: 'status' }, 'Saved'); let dirty = false, running = null, t;
  const flush = async () => { clearTimeout(t); if (running) await running; if (!dirty) return; dirty = false; el.textContent = 'Saving…'; running = saveFn().then(() => { if (!dirty) el.textContent = 'Saved'; }, (e) => { dirty = true; el.textContent = 'Not saved yet'; oops(e); t = setTimeout(flush, 6000); }); await running; running = null; };
  const leave = (e) => { if (dirty || running) { flush(); e.preventDefault(); } }; addEventListener('beforeunload', leave);
  return { el, flush, mark() { dirty = true; el.textContent = 'Editing…'; clearTimeout(t); t = setTimeout(flush, 700); }, async stop() { await flush(); clearTimeout(t); removeEventListener('beforeunload', leave); } };
}
/** Voice typing using the browser. Returns a stop function, or null if it is not supported. */
export function listen(onText, onEnd) {
  const R = window.SpeechRecognition || window.webkitSpeechRecognition; if (!R) return null;
  const r = new R(); r.lang = navigator.language || 'en-GB'; r.continuous = true; r.interimResults = true; let done = '';
  r.onresult = (e) => { let live = ''; for (let i = e.resultIndex; i < e.results.length; i++) { if (e.results[i].isFinal) done += e.results[i][0].transcript; else live += e.results[i][0].transcript; } onText(done + live); };
  r.onerror = (e) => { if (!['no-speech', 'aborted'].includes(e.error)) toast(e.error === 'not-allowed' ? 'Please allow the microphone in your browser to use voice typing.' : 'Voice typing stopped. Your browser could not reach its speech service.', 'bad'); }; r.onend = onEnd;
  try { r.start(); } catch { return null; } return () => r.stop();
}
