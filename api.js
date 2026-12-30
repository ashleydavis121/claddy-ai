// The pages talk to the in-browser backend through these few functions.
import { call, fileUrl, stream as run } from './online/backend.js';
export { fileUrl };
export const store = { me: null, pending: null };
const listeners = new Set();
export const onMe = (fn) => (listeners.add(fn), () => listeners.delete(fn));
export const setMe = (me) => { store.me = me; for (const f of [...listeners]) f(me); return me; };
let timer;
/** Refreshes the counts and storage shown in the toolbar. */
export const refreshMe = () => { clearTimeout(timer); timer = setTimeout(() => api('GET', '/me').then(setMe).catch(() => {}), 150); };
export const api = (method, path, body) => call(method, path, { body });
export const putRaw = (method, path, raw) => call(method, path, { raw });
export const stream = (path, body, handlers, signal) => run(path, body, handlers, signal);
/** One-off AI help. Returns the whole text; onText receives the text so far. */
export async function assist(mode, input, { attachments, onText, signal } = {}) {
  let out = '', note = ''; const status = (d) => dispatchEvent(new CustomEvent('claddy-status', { detail: d.text }));
  try { await run('/assist', { mode, input, attachments, model: store.me.user.settings.model }, { text: (t) => { if (!out) status({ text: '' }); out += t; onText?.(out); }, status, done: (d) => { note = d.note; } }, signal); } finally { status({ text: '' }); refreshMe(); }
  if (!out.trim()) throw Object.assign(new Error(note || 'The AI returned an empty answer. Please try again.'), { code: 'empty' });
  return out;
}
export async function upload(file, source = '') { const r = await call('POST', `/files?name=${encodeURIComponent(file.name || 'file')}${source ? '&source=' + source : ''}`, { raw: file }); refreshMe(); return r; }
