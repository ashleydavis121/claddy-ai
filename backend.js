// Everything the server used to do, now done in the browser with plain JavaScript.
import { CONFIG } from '../config.js';
import { Buffer } from '../vendor/buffer.js';
import { makeSheet, showValue, toCsv } from '../shared/formula.js';
import { ask, aiCheck, deviceProblem, hasAI, listModels, makePicture, pick, server } from './ai.js';
import { BlockParser, BUILD_PROMPT, cleanPath, isText } from './build.js';
import { AppError, extOf, fail, mimeOf, safeFileName, uid } from './common.js';
import { embedded } from './env.js';
import { extractText, xlsxRows } from './extract.js';
import { singleHtml } from './inline.js';
import { pack } from './links.js';
import { htmlToMd, htmlToText, makeDocx, makePptx, makeXlsx, pictureInfo } from './ooxml.js';
import { linkedPage, pageHtml } from './preview.js';
import { ASSIST, CHAT_PROMPT } from './prompts.js';
import { blobs, del, durable, load, now, put, putBlob, saved, T, wipe } from './store.js';
import { FILES as STARTER_FILES, TEMPLATES } from './templates.js';
import { makeZip, readZip } from './zip.js';

const MAX_UPLOAD = 50 * 1048576, B = (s) => Buffer.from(s, 'utf8');
export const ready = (async () => { await load(); await aiCheck; })();
const title = (v, d) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, 120) || d;
const own = (t, id, what) => T[t].get(id) || fail(404, `That ${what} was not found.`);
const by = (t, k, v) => [...T[t].values()].filter((r) => r[k] === v), newest = (l) => l.sort((a, b) => b.updated - a.updated);
const bytes = async (blob) => (blob instanceof Blob ? Buffer.from(await blob.arrayBuffer()) : Buffer.from(blob));

/* ---------- project files ---------- */
const filesOf = (pid) => by('files', 'pid', pid).sort((a, b) => (a.path < b.path ? -1 : 1)), fkey = (pid, p) => `${pid}|${p}`;
const read = (pid, p) => { const f = T.files.get(fkey(pid, p)); return f ? Buffer.from(blobs.get(f.blob)) : null; };
const touch = (pid) => put('projects', pid, { ...T.projects.get(pid), updated: now() });
function write(pid, path, data) {
  if (data.length > 25 * 1048576) fail(413, 'That file is too large for a project (25 MB limit).'); const k = fkey(pid, path), old = T.files.get(k), same = old && blobs.get(old.blob);
  if (!old && filesOf(pid).length >= 500) fail(400, 'A project can hold up to 500 files.');
  const u = new Uint8Array(data); if (same && same.length === u.length && same.every((x, i) => x === u[i])) return;
  put('files', k, { pid, path, blob: putBlob(u), size: u.length, updated: now() }); touch(pid);
}
const removeFile = (pid, path) => { del('files', fkey(pid, path)); touch(pid); };
function version(pid, label) {
  const manifest = filesOf(pid).map(({ path, blob, size }) => ({ path, blob, size })); if (!manifest.length) return null;
  const all = by('versions', 'pid', pid).sort((a, b) => b.created - a.created); if (all[0] && JSON.stringify(all[0].manifest) === JSON.stringify(manifest)) return all[0].id;
  const id = uid(); put('versions', id, { id, pid, label: label.slice(0, 120), manifest, created: now() }); all.slice(49).forEach((v) => del('versions', v.id)); return id;
}
const reader = (pid) => (p) => read(pid, p), paths = (pid) => filesOf(pid).map((f) => f.path), project = (id) => own('projects', id, 'project');
/** The page shown in Live Preview: one self-contained document for a sealed frame. */
export const previewPage = (pid, page) => pageHtml(reader(pid), paths(pid), page); export { linkedPage };
const urls = new Map();
export function fileUrl(id) { const f = T.uploads.get(id), b = f && blobs.get(f.blob); if (!b) return ''; if (!urls.has(f.blob)) urls.set(f.blob, URL.createObjectURL(new Blob([b], { type: f.mime }))); return urls.get(f.blob); }

/* ---------- shapes the pages expect ---------- */
const fileOut = ({ blob, ...f }) => ({ ...f, url: /^(image\/(png|jpeg|gif|webp|avif)|audio|video)/.test(f.mime) ? fileUrl(f.id) : '' });
const convOut = ({ id, title: t, projectId, model, created, updated }) => ({ id, title: t, projectId, model, created, updated });
const itemOut = (i, full) => ({ id: i.id, kind: i.kind, title: i.title, created: i.created, updated: i.updated, ...(full && { data: structuredClone(i.data) }) });
const msgs = (cid) => by('messages', 'cid', cid).sort((a, b) => a.created - b.created), chatMd = (v) => `# ${v.title}\n\n${msgs(v.id).map((m) => `**${m.role === 'user' ? 'You' : 'Claddy AI'}**\n\n${m.content}`).join('\n\n---\n\n')}\n`;
const profile = () => T.meta.get('profile') || { name: 'Guest', settings: {}, created: 0 };
let quota = 0; Promise.resolve().then(() => navigator.storage?.estimate?.()).then((e) => { quota = e?.quota || 0; }).catch(() => {});
const used = () => [...T.files.values(), ...T.uploads.values()].reduce((n, f) => n + f.size, 0) + [...T.items.values()].reduce((n, i) => n + JSON.stringify(i.data).length, 0);
function me() {
  const p = profile();
  return { user: { ...p, id: 'me', plan: 'free' }, durable, embedded, maxUpload: MAX_UPLOAD, storage: { used: used(), limit: Math.min(quota || 1073741824, 10 * 1073741824) }, counts: { projects: T.projects.size, prompts: by('items', 'kind', 'prompt').length, conversations: T.conversations.size },
    models: listModels(), aiProblem: deviceProblem(), services: { ai: hasAI(), image: !!CONFIG.imageServer && !embedded, search: !embedded }, server: server(), proLink: CONFIG.proLink, proPrice: CONFIG.proPrice };
}
function saveUpload(name, mime, blob, source = 'upload') { const id = uid(), t = now(); return put('uploads', id, { id, name: safeFileName(name), mime, blob: putBlob(blob), size: blob.size, source, created: t, updated: t }); }

/* ---------- searching Wikipedia ---------- */
async function search(q) {
  if (embedded) fail(503, 'Web search is switched off inside this preview page. It works once Claddy AI is on your own web address.');
  let j; try { j = await (await fetch(`https://en.wikipedia.org/w/api.php?origin=*&action=query&format=json&generator=search&gsrlimit=10&gsrsearch=${encodeURIComponent(q)}&prop=extracts|info&exintro=1&explaintext=1&exsentences=3&exlimit=10&inprop=url`, { signal: AbortSignal.timeout(20000) })).json(); } catch { fail(502, 'Wikipedia could not be reached just now. Please try again.'); }
  return { results: Object.values(j.query?.pages || {}).sort((a, b) => a.index - b.index).map((r) => ({ title: r.title, url: r.fullurl, snippet: r.extract || '' })) };
}

/* ---------- talking to the AI ---------- */
const personal = () => { const s = profile().settings.instructions?.trim(); return s ? `\n\nThe customer's standing preferences:\n${s}` : ''; };
const note = (s) => (s === 'length' ? 'The answer reached its maximum length. Say "continue" to carry on, or ask for less at a time.' : '');
async function attachments(ids) {
  const out = []; let left = 150000;
  for (const id of ids) { const f = T.uploads.get(id); if (!f) { out.push({ type: 'text', text: '[An attached file has since been deleted.]' }); continue; } if (/^image\//.test(f.mime)) { out.push({ type: 'text', text: `[The customer attached a picture, "${f.name}". You cannot see pictures, so say so if it matters.]` }); continue; } const r = await extractText(f.name, f.mime, await bytes(blobs.get(f.blob))), t = r.text.slice(0, left); left -= t.length; out.push({ type: 'text', text: t ? `Attached file "${f.name}":\n<file>\n${t}\n</file>` : `Attached file "${f.name}" could not be read. ${r.note || ''}` }); }
  return out;
}
async function history(cid) {
  const rows = msgs(cid).filter((m) => m.content || m.attachments.length).slice(-30), out = [];
  for (const [i, m] of rows.entries()) { const c = m.role === 'user' && m.attachments.length && rows.length - i <= 6 ? await attachments(m.attachments.map((a) => a.id)) : []; const t = m.content + (m.meta.files?.length ? `\n\n[Files changed: ${m.meta.files.map((f) => f.path).join(', ')}]` : ''); if (t.trim()) c.push({ type: 'text', text: t }); if (!c.length) continue; if (out.at(-1)?.role === m.role) out.at(-1).content.push(...c); else out.push({ role: m.role, content: c }); }
  while (out[0]?.role === 'assistant') out.shift(); return out;
}
const withSearch = async (m, q, s) => { s.send('status', { text: 'Searching Wikipedia' }); const r = (await search(q.slice(0, 200))).results.slice(0, 5); m.at(-1).content.push({ type: 'text', text: `Search results (cite as [1], [2]):\n${r.map((x, i) => `[${i + 1}] ${x.title}\n${x.snippet}`).join('\n\n') || 'No results.'}` }); return r.map(({ title: t, url }) => ({ title: t, url })); };
const addMsg = (cid, role, content, atts = [], meta = {}) => { const id = uid(), t = now(); put('messages', id, { id, cid, role, content, attachments: atts, meta, created: t }); put('conversations', cid, { ...T.conversations.get(cid), updated: t }); return id; };
const newConv = (text, model, projectId = null) => { const id = uid(), t = now(); return put('conversations', id, { id, projectId, title: title(text.length > 60 ? text.slice(0, 57) + '...' : text, 'New chat'), model, created: t, updated: t }); };
function projectText(pid, small) { let left = small ? 9000 : 160000, out = 'Current project files:\n'; const f = filesOf(pid); if (!f.length) return out + '(none yet)'; for (const x of f) { if (!isText(x.path)) { out += `\n[picture or other file: ${x.path}]\n`; continue; } const t = read(pid, x.path).toString('utf8'); if (t.length > left) { out += `\n[${x.path} is too long to include. Do not rewrite it.]\n`; continue; } left -= t.length; out += `\nFILE: ${x.path}\n\`\`\`${extOf(x.path)}\n${t}\n\`\`\`\n`; } return out; }

async function chat(b, s, signal) {
  const text = String(b.text || '').trim().slice(0, 100000), ids = (b.attachments || []).slice(0, 10), files = ids.map((id) => own('uploads', id, 'attachment')).map(({ id, name, mime, size }) => ({ id, name, mime, size }));
  let v = b.conversationId ? own('conversations', b.conversationId, 'chat') : null; const p = b.projectId ? project(b.projectId) : null;
  if (b.retry) { const l = v ? msgs(v.id) : []; if (l.at(-1)?.role === 'assistant') del('messages', l.pop().id); if (!l.length) fail(400, 'Nothing to try again.'); }
  else { if (!text && !files.length) fail(400, 'Type a message first.'); v ||= newConv(text || files[0].name, b.model, p?.id ?? null); if (p && v.projectId !== p.id) v = put('conversations', v.id, { ...v, projectId: p.id }); if (v.title === 'New chat' && !msgs(v.id).length) v = put('conversations', v.id, { ...v, title: title((text || files[0].name).slice(0, 60)) }); addMsg(v.id, 'user', text, files); }
  await saved(); s.send('start', { conversationId: v.id, title: v.title }); // the message is saved before the AI is asked
  const model = pick(b.model), small = model.kind === 'device', messages = await history(v.id), question = msgs(v.id).findLast((m) => m.role === 'user')?.content || '';
  let out = '', sources = [], undo = null, parser = null, system = CHAT_PROMPT(profile().name === 'Guest' ? '' : profile().name) + personal(); const changed = [], problems = [];
  if (b.webSearch) sources = await withSearch(messages, question, s);
  const onText = (t) => { out += t; s.send('text', { text: t }); };
  if (p) {
    system = BUILD_PROMPT + personal(); messages.at(-1).content.unshift({ type: 'text', text: projectText(p.id, small) });
    const before = () => { if (undo === null) undo = version(p.id, `Before: ${question.slice(0, 80) || 'a change'}`) || ''; };
    for (const f of files.filter((x) => /^image\//.test(x.mime))) { before(); const path = cleanPath(`images/${f.name.replace(/[^\w.-]+/g, '-')}`); write(p.id, path, await bytes(blobs.get(T.uploads.get(f.id).blob))); changed.push({ path, action: 'added' }); messages.at(-1).content.push({ type: 'text', text: `The attached picture is saved in the project as ${path}. Use it.` }); s.send('file', { path, action: 'added' }); }
    const step = (raw, fn) => { let path = raw; try { path = cleanPath(raw); before(); const action = fn(path), i = changed.findIndex((x) => x.path === path); if (i < 0) changed.push({ path, action }); else if (action === 'removed' || changed[i].action !== 'created') changed[i].action = action; s.send('file', { path, action }); } catch (e) { if (!(e instanceof AppError)) throw e; problems.push(e.message); s.send('file', { path, action: 'failed' }); } };
    const h = { onText, onStart: (kind, path) => s.send('working', { path }), onFile: (path, body) => step(path, (q) => { const had = T.files.has(fkey(p.id, q)); write(p.id, q, B(body)); return had ? 'updated' : 'created'; }) };
    parser = new BlockParser(h, () => paths(p.id));
  }
  let r = { stop: 'end' }, error = null;
  try { r = await ask({ model, system, messages, signal, maxTokens: p ? 4500 : 2500, onText: (t) => (parser ? parser.push(t) : onText(t)), onStatus: (t) => s.send('status', { text: t }) }); } catch (e) { error = e; }
  const cut = parser?.end(); if (cut) problems.push(`${cut} was not finished, so it was not saved.${small ? ' Try asking for something smaller.' : ''}`);
  if (p && !error && !changed.length && small && filesOf(p.id).some((f) => f.size > 9000)) problems.push('This project has files that are too long for the AI on this device to change. You can edit them in Code view.');
  const n = [signal.aborted ? 'Stopped.' : error ? '' : note(r.stop), ...problems].filter(Boolean).join(' ');
  if (p && changed.length) version(p.id, question.slice(0, 100) || 'AI change');
  if ((out.trim() || changed.length || n) && T.conversations.has(v.id)) { const meta = { model: model.name, ...(sources.length && { sources }), ...(changed.length && { files: changed, undo: undo || undefined }), ...(n && { note: n }) }; addMsg(v.id, 'assistant', out.trim(), [], meta); await saved(); s.send('saved', { note: n, sources, files: changed, undo: undo || undefined, model: model.name }); }
  if (error) throw error;
}
const steps = (m) => ({ role: 'user', content: [{ type: 'text', text: m }] });
async function assist(b, s, signal) {
  if (!Object.hasOwn(ASSIST, b.mode)) fail(400, 'Unknown tool.'); const input = String(b.input || '').trim() || fail(400, 'Add some text first.'), model = pick(b.model);
  const r = await ask({ model, system: ASSIST[b.mode] + (['writing', 'document'].includes(b.mode) ? personal() : ''), messages: [{ role: 'user', content: [...await attachments(b.attachments || []), { type: 'text', text: input }] }], maxTokens: 3500, signal, onText: (t) => s.send('text', { text: t }), onStatus: (t) => s.send('status', { text: t }) }); s.send('done', { note: note(r.stop) });
}
async function runAgent(id, b, s, signal) {
  const it = own('items', id, 'agent'), a = it.data, goal = String(b.input || '').trim() || fail(400, 'Tell the agent what to do first.'), list = (a.steps || []).filter(Boolean).slice(0, 10); if (!list.length) list.push('Complete the task.');
  const model = pick(a.model || b.model), v = newConv(`${it.title}: ${goal}`, model.id); addMsg(v.id, 'user', goal); s.send('start', { conversationId: v.id }); let out = '', sources = []; const push = (t) => { out += t; s.send('text', { text: t }); };
  const system = `You are "${it.title}", an AI agent inside Claddy AI. Your instructions:\n${a.instructions || 'Help the customer.'}\n\nDo only the current step, building on earlier results. You can only read and write text; never claim to have done anything outside this conversation.`;
  try { for (const [i, st] of list.entries()) { s.send('step', { index: i }); if (list.length > 1) push(`${i ? '\n\n' : ''}## Step ${i + 1}: ${st}\n\n`); const m = [steps(`Task: ${goal}\n\n${out ? `Work so far:\n${out.slice(-9000)}\n\n` : ''}Current step (${i + 1} of ${list.length}): ${st}`)]; if (a.webSearch && !i) sources = await withSearch(m, goal, s); await ask({ model, system, messages: m, maxTokens: 1500, signal, onText: push, onStatus: (t) => s.send('status', { text: t }) }); } } finally { if (out.trim()) addMsg(v.id, 'assistant', out.trim(), [], { model: model.name, agent: it.title, ...(sources.length && { sources }) }); await saved(); }
  s.send('done', {});
}
/** Same live events as before: calls handlers.text(t), handlers.file(d) and so on. */
export async function stream(path, body, handlers, signal = new AbortController().signal) {
  await ready; const s = { send: (type, d = {}) => handlers[type]?.(type === 'text' ? d.text : d) }, a = path.match(/^\/agents\/([\w-]+)\/run$/);
  if (path === '/chat') await chat(body, s, signal); else if (path === '/assist') await assist(body, s, signal); else if (a) await runAgent(a[1], body, s, signal); else fail(404, 'Not found.');
}

/* ---------- exports ---------- */
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
async function exportItem(i, ext) {
  const d = i.data, F = (data) => ({ name: `${safeFileName(i.title)}.${ext}`, data });
  if (i.kind === 'document') { const h = String(d.html || ''); if (ext === 'docx') return F(makeDocx(i.title, h)); if (ext === 'md') return F(B(htmlToMd(h))); if (ext === 'txt') return F(B(htmlToText(h))); if (ext === 'html') return F(B(`<!doctype html>\n<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(i.title)}</title><style>body{max-width:46rem;margin:3rem auto;padding:0 1.25rem;font:1.05rem/1.65 system-ui,sans-serif;color:#1c1830}h1,h2,h3{line-height:1.25;color:#3b1a8f}table{border-collapse:collapse}td,th{border:1px solid #c9c1dd;padding:.4rem .7rem;text-align:left}</style></head><body>\n${h}\n</body></html>`)); }
  if (i.kind === 'spreadsheet') { const rows = d.rows || []; if (ext === 'xlsx') return F(makeXlsx(i.title, rows)); if (ext === 'csv') { const s = makeSheet(rows); return F(B('\uFEFF' + toCsv(rows.map((r, y) => r.map((c, x) => (String(c ?? '')[0] === '=' ? showValue(s.value(y, x)) : c)))))); } }
  if (i.kind === 'presentation' && ext === 'pptx') { const slides = await Promise.all((d.slides || []).map(async (s) => { const f = s.image && T.uploads.get(s.image), data = f && (await bytes(blobs.get(f.blob))), info = data && pictureInfo(data); return { ...s, notes: String(s.notes || ''), picture: info ? { ...info, data } : null }; })); return F(makePptx(i.title, slides, d.theme)); }
  if (ext === 'json') return F(B(JSON.stringify({ title: i.title, ...d }, null, 2))); return fail(400, 'That format is not available here.');
}
async function backup() { const out = [], rows = {}; for (const t of ['projects', 'files', 'versions', 'conversations', 'messages', 'items', 'uploads']) rows[t] = [...T[t]]; rows.meta = [['profile', profile()]]; out.push({ name: 'claddy-backup.json', data: JSON.stringify({ app: 'claddy-ai', v: 1, rows }) }); for (const [k, v] of blobs) out.push({ name: `blobs/${k}`, data: await bytes(v) }); return { name: `Claddy AI backup ${new Date().toISOString().slice(0, 10)}.zip`, data: makeZip(out) }; }
export async function restore(file) {
  let z, j; try { z = readZip(await bytes(file), 200 * 1048576); j = JSON.parse(z.get('claddy-backup.json')().toString('utf8')); if (j.app !== 'claddy-ai') throw 0; } catch { fail(400, 'That is not a Claddy AI backup file.'); }
  const ids = new Map(), ref = (o) => ({ ...o, blob: ids.get(o.blob) }), up = new Map(j.rows.uploads.map(([, u]) => [u.blob, u.mime]));
  for (const [n, get] of z) if (n.startsWith('blobs/')) { const k = n.slice(6), d = new Uint8Array(get()); ids.set(k, putBlob(up.has(k) ? new Blob([d], { type: up.get(k) }) : d)); }
  for (const [t, rows] of Object.entries(j.rows)) if (T[t]) for (const [id, r] of rows) if (t !== 'meta' || !T.meta.has(id)) put(t, id, t === 'files' || t === 'uploads' ? ref(r) : t === 'versions' ? { ...r, manifest: r.manifest.map(ref) } : r); await saved();
}

/* ---------- the addresses the pages call ---------- */
const R = [], on = (m, p, f) => R.push([m, new RegExp('^' + p.replace(/:(\w+)/g, '(?<$1>[\\w-]+)') + '$'), f]), OK = { ok: true };
on('GET', '/me', me);
on('PATCH', '/me', ({ b }) => { const p = profile(); put('meta', 'profile', { ...p, name: b.name !== undefined ? title(b.name, p.name) : p.name, settings: { ...p.settings, ...b.settings }, created: p.created || Date.now() }); return me(); });
on('POST', '/wipe', async () => { await wipe(); return OK; });
on('GET', '/conversations', ({ q }) => { const t = q.get('q')?.trim().toLowerCase(), hit = t && new Set([...T.messages.values()].filter((m) => m.content.toLowerCase().includes(t)).map((m) => m.cid)); return newest([...T.conversations.values()].filter((v) => !t || hit.has(v.id) || v.title.toLowerCase().includes(t))).map(convOut); });
on('DELETE', '/conversations', () => { for (const k of [...T.messages.keys()]) del('messages', k); for (const k of [...T.conversations.keys()]) del('conversations', k); return OK; });
on('GET', '/conversations/:id', ({ p }) => { const v = own('conversations', p.id, 'chat'); return { ...convOut(v), messages: structuredClone(msgs(v.id)) }; });
on('PATCH', '/conversations/:id', ({ p, b }) => { const v = own('conversations', p.id, 'chat'); return convOut(put('conversations', v.id, { ...v, title: b.title !== undefined ? title(b.title, v.title) : v.title, projectId: b.projectId === undefined ? v.projectId : b.projectId })); });
on('DELETE', '/conversations/:id', ({ p }) => { msgs(p.id).forEach((m) => del('messages', m.id)); del('conversations', p.id); return OK; });
on('POST', '/conversations/:id/clear', ({ p }) => { msgs(p.id).forEach((m) => del('messages', m.id)); return OK; });
on('GET', '/conversations/:id/export', ({ p }) => { const v = own('conversations', p.id, 'chat'); return { name: safeFileName(v.title) + '.md', data: B(chatMd(v)) }; });
on('GET', '/search', ({ q }) => search(q.get('q')));
on('POST', '/images', async ({ b }) => fileOut(saveUpload(`${b.prompt.slice(0, 50)}.png`, 'image/png', await makePicture(b.prompt, b.size), 'ai')));
on('GET', '/files', () => newest([...T.uploads.values()]).map(fileOut));
on('POST', '/files', ({ q, raw }) => { const name = safeFileName(q.get('name') || 'file'); if (!raw.size) fail(400, 'That file is empty.'); if (raw.size > MAX_UPLOAD) fail(413, 'That file is too large. The limit is 50 MB.'); let mime = mimeOf(name).split(';')[0]; if (mime === 'application/octet-stream' && /^(audio|video)\//.test(raw.type)) mime = raw.type.split(';')[0]; if (extOf(name) === 'webm' && raw.type.startsWith('audio/')) mime = 'audio/webm'; return fileOut(saveUpload(name, mime, new Blob([raw], { type: mime }), q.get('source') || 'upload')); });
on('GET', '/files/:id/content', async ({ p }) => { const f = own('uploads', p.id, 'file'); return { name: f.name, data: blobs.get(f.blob) }; });
on('GET', '/files/:id/text', async ({ p }) => { const f = own('uploads', p.id, 'file'), r = await extractText(f.name, f.mime, await bytes(blobs.get(f.blob))); return { ...r, length: r.text.length, text: r.text.slice(0, 500000) }; });
on('GET', '/files/:id/rows', async ({ p }) => { const f = own('uploads', p.id, 'file'), d = await bytes(blobs.get(f.blob)); try { return { sheets: xlsxRows(d).map((s) => ({ name: s.name, rows: s.rows.map((r) => Array.from(r, (x) => (x && typeof x === 'object' ? x.f : x ?? ''))) })) }; } catch { return fail(422, 'That Excel file could not be read.'); } });
on('PATCH', '/files/:id', ({ p, b }) => { const f = own('uploads', p.id, 'file'), e = extOf(f.name); let n = safeFileName(b.name, f.name); if (e && extOf(n) !== e) n += '.' + e; return fileOut(put('uploads', f.id, { ...f, name: n, updated: now() })); });
on('DELETE', '/files/:id', ({ p }) => { own('uploads', p.id, 'file'); del('uploads', p.id); return OK; });
on('GET', '/templates', () => TEMPLATES);
on('GET', '/projects', () => newest([...T.projects.values()]).map((p) => { const f = filesOf(p.id); return { ...p, files: f.length, size: f.reduce((n, x) => n + x.size, 0), links: 0 }; }));
on('POST', '/projects', ({ b }) => { const id = uid(), t = now(), tpl = b.template && TEMPLATES.find((x) => x.id === b.template); put('projects', id, { id, name: title(b.name, tpl?.name || 'My project'), created: t, updated: t }); if (tpl) { for (const [k, v] of Object.entries(STARTER_FILES[tpl.id])) write(id, k, B(v)); version(id, 'Starting point'); } else if (b.html?.trim()) { write(id, 'index.html', B(b.html)); version(id, 'From chat'); } return { ...T.projects.get(id) }; });
on('GET', '/projects/:id', ({ p }) => { const x = project(p.id); return { ...x, files: filesOf(x.id).map(({ path, size, updated }) => ({ path, size, updated, text: isText(path) })), conversationId: newest(by('conversations', 'projectId', x.id))[0]?.id || null }; });
on('PATCH', '/projects/:id', ({ p, b }) => { const x = project(p.id); return put('projects', x.id, { ...x, name: title(b.name, x.name), updated: now() }); });
on('DELETE', '/projects/:id', ({ p }) => { project(p.id); for (const f of filesOf(p.id)) del('files', fkey(p.id, f.path)); by('versions', 'pid', p.id).forEach((v) => del('versions', v.id)); by('conversations', 'projectId', p.id).forEach((v) => put('conversations', v.id, { ...v, projectId: null })); del('projects', p.id); return OK; });
on('POST', '/projects/:id/duplicate', ({ p }) => { const x = project(p.id), id = uid(), t = now(); put('projects', id, { id, name: title(x.name + ' (copy)'), created: t, updated: t }); for (const f of filesOf(x.id)) put('files', fkey(id, f.path), { ...f, pid: id }); return T.projects.get(id); });
on('GET', '/projects/:id/file', ({ p, q }) => { const f = cleanPath(q.get('path')), d = read(project(p.id).id, f) || fail(404, 'That file was not found.'); return q.has('download') ? { name: f.split('/').pop(), data: d } : { path: f, text: d.toString('utf8') }; });
on('PUT', '/projects/:id/file', async ({ p, q, raw }) => { const x = project(p.id), f = cleanPath(q.get('path')); if (q.has('new') && read(x.id, f)) fail(409, 'There is already a file with that name.'); write(x.id, f, await bytes(raw)); return { path: f }; });
on('DELETE', '/projects/:id/file', ({ p, q }) => { const x = project(p.id), f = cleanPath(q.get('path')); if (!read(x.id, f)) fail(404, 'That file was not found.'); version(x.id, `Before deleting ${f}`); removeFile(x.id, f); return OK; });
on('POST', '/projects/:id/rename-file', ({ p, b }) => { const x = project(p.id), a = cleanPath(b.from), z = cleanPath(b.to), f = T.files.get(fkey(x.id, a)) || fail(404, 'That file was not found.'); if (T.files.has(fkey(x.id, z))) fail(409, 'There is already a file with that name.'); del('files', fkey(x.id, a)); put('files', fkey(x.id, z), { ...f, path: z }); touch(x.id); return { path: z }; });
on('GET', '/projects/:id/versions', ({ p }) => by('versions', 'pid', p.id).sort((a, b) => b.created - a.created).map(({ id, label, created, manifest }) => ({ id, label, created, files: manifest.length })));
on('POST', '/projects/:id/versions', ({ p, b }) => { const x = project(p.id), t = title(b.label, 'Saved'), id = version(x.id, t) || fail(400, 'There is nothing in this project to save yet.'); put('versions', id, { ...T.versions.get(id), label: t }); touch(x.id); return { id }; });
on('POST', '/projects/:id/versions/:vid/restore', ({ p }) => { const x = project(p.id), v = own('versions', p.vid, 'version'); version(x.id, 'Before restoring an earlier version'); for (const f of filesOf(x.id)) del('files', fkey(x.id, f.path)); for (const f of v.manifest) put('files', fkey(x.id, f.path), { pid: x.id, ...f, updated: now() }); touch(x.id); return OK; });
on('GET', '/projects/:id/download/zip', ({ p }) => { const x = project(p.id), root = safeFileName(x.name, 'project'), f = filesOf(x.id); if (!f.length) fail(400, 'This project has no files to download yet.'); return { name: root + '.zip', data: makeZip(f.map((y) => ({ name: `${root}/${y.path}`, data: read(x.id, y.path) }))) }; });
on('GET', '/projects/:id/download/html', ({ p }) => { const x = project(p.id), r = singleHtml(reader(x.id), paths(x.id)) || fail(400, 'This project needs an index.html page first.'); return { name: safeFileName(x.name, 'project') + '.html', data: B(r.html) }; });
on('GET', '/projects/:id/download/check', ({ p }) => { const x = project(p.id), f = filesOf(x.id), r = singleHtml(reader(x.id), paths(x.id)); return { files: f.length, single: !!r, warnings: r?.warnings || [], size: f.reduce((n, y) => n + y.size, 0) }; });
on('POST', '/projects/:id/link', async ({ p, b }) => {
  if (embedded) fail(400, 'Private links work once Claddy AI is on your own web address.'); const x = project(p.id), files = {}; if (b.locked && String(b.password || '').length < 6) fail(400, 'Choose a password of at least 6 characters.');
  for (const f of filesOf(x.id)) { const d = read(x.id, f.path); files[f.path] = isText(f.path) ? d.toString('utf8') : { b: d.toString('base64') }; } if (!files['index.html']) fail(400, 'This project needs an index.html page first.');
  const s = await pack({ name: x.name, files, ends: b.hours > 0 ? Date.now() + b.hours * 3600e3 : 0 }, b.locked ? b.password : ''); if (s.length > 1500000) fail(413, 'This project is too large to fit inside a link. Download the ZIP instead.');
  return { url: new URL('view.html', location.href.split('#')[0]).href + '#' + s, length: s.length };
});
const KINDS = new Set(['document', 'spreadsheet', 'presentation', 'prompt', 'agent', 'tool']);
on('GET', '/items', ({ q }) => newest(by('items', 'kind', q.get('kind'))).map((i) => itemOut(i, ['prompt', 'agent', 'tool'].includes(i.kind))));
on('POST', '/items', ({ b }) => { if (!KINDS.has(b.kind)) fail(400, 'Unknown kind.'); const id = uid(), t = now(); return itemOut(put('items', id, { id, kind: b.kind, title: title(b.title, 'Untitled'), data: b.data, created: t, updated: t }), true); });
on('GET', '/items/:id', ({ p }) => itemOut(own('items', p.id, 'item'), true));
on('PUT', '/items/:id', ({ p, b }) => { const i = own('items', p.id, 'item'); return itemOut(put('items', i.id, { ...i, title: b.title !== undefined ? title(b.title, 'Untitled') : i.title, data: b.data || i.data, updated: now() })); });
on('DELETE', '/items/:id', ({ p }) => { own('items', p.id, 'item'); del('items', p.id); return OK; });
on('GET', '/items/:id/export', ({ p, q }) => exportItem(own('items', p.id, 'item'), q.get('format')));
on('GET', '/recent', () => newest([...[...T.projects.values()].map((p) => ({ type: 'project', id: p.id, name: p.name, updated: p.updated })), ...[...T.items.values()].filter((i) => ['document', 'spreadsheet', 'presentation'].includes(i.kind)).map((i) => ({ type: i.kind, id: i.id, name: i.title, updated: i.updated })), ...[...T.uploads.values()].map((f) => ({ type: 'file', ...fileOut(f) }))]).slice(0, 60));
on('GET', '/export', backup);

export async function call(method, path, { body, raw } = {}) {
  await ready; const u = new URL(path, 'http://x'), hit = R.find(([m, re]) => m === method && re.test(u.pathname)); if (!hit) fail(404, 'That address does not exist.');
  const out = await hit[2]({ p: u.pathname.match(hit[1]).groups || {}, q: u.searchParams, b: body === undefined ? {} : structuredClone(body), raw: raw === undefined ? undefined : raw instanceof Blob ? raw : new Blob([raw]) });
  if (method !== 'GET') await saved(); return out;
}
