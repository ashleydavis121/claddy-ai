// Opens a private link, or a project in its own tab. The project always runs in a sealed frame.
import { Buffer } from './vendor/buffer.js';
import { locked, unpack } from './online/links.js';
import { linkedPage, pageHtml, SANDBOX } from './online/preview.js';

const el = (t, p = {}, ...k) => { const e = Object.assign(document.createElement(t), p); e.append(...k); return e; };
function card(title, text, ...more) { document.body.replaceChildren(el('main', {}, el('div', {}, el('img', { src: './assets/img/claddy-avatar.webp', alt: 'Claddy the purple dragon', width: 110 }), el('h1', {}, title), el('p', { textContent: text }), ...more))); }
function show(name, read, list) {
  let page = 'index.html'; const f = el('iframe', { title: name }); f.setAttribute('sandbox', SANDBOX); const draw = () => { f.srcdoc = pageHtml(read, list, page); };
  addEventListener('message', (e) => { if (e.source === f.contentWindow && e.data?.claddyPreview && e.data.page) { page = linkedPage(page, String(e.data.page)); draw(); } });
  document.title = name; document.body.replaceChildren(f); draw();
}
function open(d) {
  if (d.ends && d.ends < Date.now()) return card('This link has expired', 'Please ask the owner for a new one.');
  const files = new Map(Object.entries(d.files).map(([k, v]) => [k, typeof v === 'string' ? Buffer.from(v, 'utf8') : Buffer.from(v.b, 'base64')])); show(d.name, (p) => files.get(p) || null, [...files.keys()]);
}
const h = location.hash.slice(1);
addEventListener('hashchange', () => location.reload());
if (h.startsWith('t.')) {
  const { load, T, blobs } = await import('./online/store.js'); await load(); const id = h.slice(2), p = T.projects.get(id);
  if (p) { const fs = [...T.files.values()].filter((f) => f.pid === id); show(p.name, (x) => { const f = fs.find((y) => y.path === x); return f ? Buffer.from(blobs.get(f.blob)) : null; }, fs.map((f) => f.path)); } else card('Project not found', 'Open this project from Claddy AI in the same browser.');
} else if (h && locked(h)) {
  const i = el('input', { type: 'password', id: 'pw', required: true, autocomplete: 'off' }), msg = el('p', { role: 'alert' }), f = el('form', {}, el('label', { htmlFor: 'pw', textContent: 'Password' }), i, el('button', { textContent: 'Open project' }), msg);
  f.onsubmit = async (e) => { e.preventDefault(); msg.textContent = 'Opening…'; try { open(await unpack(h, i.value)); } catch { msg.textContent = 'That password is not right. Please try again.'; } }; card('Password needed', 'Enter the password you were given to open this project.', f); i.focus();
} else { try { open(await unpack(h)); } catch { card('This link does not work', 'It may have been cut short when it was sent. Ask for it to be sent again.'); } }
