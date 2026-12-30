// Claddy's own AI. It never contacts Claude, ChatGPT or any other AI company.
//  - "device": a freely licensed open model runs inside the visitor's browser, on their own computer.
//  - "server": the site owner's (or the visitor's) own AI server, such as Ollama.
import { CONFIG } from '../config.js';
import { AppError } from './common.js';
import { embedded } from './env.js';
import { T, put } from './store.js';

// All three are Qwen3 open models, Apache 2.0 licence (commercial use allowed).
const DEVICE = {
  fast: { name: 'Claddy AI (Fast)', about: 'Smallest and quickest. Good for short questions and simple rewrites.', file: 'Qwen3-0.6B', size: 'about 0.5 GB', needs: 'Most laptops and recent phones', window: 4096 },
  smart: { name: 'Claddy AI (Smart)', about: 'The everyday choice for chat, writing and simple web pages.', file: 'Qwen3-1.7B', size: 'about 1 GB', needs: 'A computer with 8 GB of memory', window: 8192 },
  expert: { name: 'Claddy AI (Expert)', about: 'The most capable. Better answers and better web pages, but slower.', file: 'Qwen3-4B', size: 'about 2.5 GB', needs: 'A computer with 16 GB of memory and a good graphics chip', window: 8192 },
};
let gpu = null, f16 = false;
export const aiCheck = (async () => { try { const a = !embedded && (await Promise.race([navigator.gpu?.requestAdapter(), new Promise((r) => setTimeout(r, 4000))])); gpu = !!a; f16 = !!a?.features?.has('shader-f16'); } catch { gpu = false; } })();
const installed = () => T.meta.get('installed') || {};
/** The server set by the owner, or one this visitor typed in Settings. */
export const server = () => (CONFIG.aiServer ? { base: CONFIG.aiServer, model: CONFIG.aiServerModel, owner: true } : T.meta.get('server') || null);
export const setServer = (s) => put('meta', 'server', s);
export const deviceProblem = () => (embedded ? 'Claddy\'s AI cannot run inside this preview page, because claude.ai blocks the download it needs. It runs once Claddy AI is on your own web address.' : gpu === false ? 'This browser cannot run Claddy\'s AI on this device. Use the latest Chrome or Edge on a computer, or connect your own AI server in Settings.' : '');

export function listModels() {
  const s = server(); if (s && !embedded) return [{ id: 'server', name: 'Claddy AI (My server)', about: 'Runs on your own AI server.', ready: true, kind: 'server', model: s.model }];
  return ['smart', 'fast', 'expert'].map((id) => ({ id, ...DEVICE[id], kind: 'device', ready: !!installed()[id] && gpu !== false }));
}
export const hasAI = () => listModels().some((m) => m.ready);
export function pick(id) { const l = listModels(), m = l.find((x) => x.id === id && x.ready) || l.find((x) => x.ready); if (!m) throw new AppError(503, deviceProblem() || "Claddy's AI is not set up on this device yet. Open AI Models and choose one to download.", 'ai_not_configured'); return m; }

/* ---------- the AI on this device ---------- */
let lib = null, engine = null, loaded = '', loading = null, report = () => {}, line = Promise.resolve();
const fileId = (id) => `${DEVICE[id].file}-${f16 ? 'q4f16_1' : 'q4f32_1'}-MLC`;
async function setup() {
  lib ||= await import('../vendor/webllm.js');
  const want = Object.keys(DEVICE).map(fileId), list = lib.prebuiltAppConfig.model_list.filter((m) => want.includes(m.model_id)).map((m) => (CONFIG.modelFiles ? { ...m, model: `${CONFIG.modelFiles.replace(/\/+$/, '')}/${m.model_id}` } : m));
  return { appConfig: { ...lib.prebuiltAppConfig, model_list: list } };
}
/** Downloads (the first time) and starts a model. onProgress receives { share: 0-1, text }. */
export async function start(id, onProgress = () => {}) {
  await aiCheck; if (deviceProblem()) throw new AppError(503, deviceProblem(), 'ai_not_configured');
  report = onProgress; if (loading) await loading.catch(() => {}); if (loaded === id) return engine;
  loading = (async () => {
    const cfg = await setup();
    if (!engine) engine = new lib.WebWorkerMLCEngine(new Worker(new URL('./engine-worker.js', import.meta.url), { type: 'module' }), { ...cfg, initProgressCallback: (p) => report({ share: p.progress || 0, text: /fetching|loading model from cache|cache/i.test(p.text) ? (/from cache/i.test(p.text) ? 'Waking Claddy up' : 'Downloading') : 'Getting ready' }) });
    loaded = ''; await engine.reload(fileId(id), { context_window_size: DEVICE[id].window }); loaded = id;
    if (!installed()[id]) put('meta', 'installed', { ...installed(), [id]: Date.now() });
    return engine;
  })();
  try { return await loading; } catch (e) { console.error('[ai]', e); engine = null; loaded = ''; const m = String(e?.message || e); throw new AppError(502, /quota|storage/i.test(m) ? 'There is not enough free space on this device for that model. Try a smaller one.' : /memory|device.*lost|buffer/i.test(m) ? 'This device does not have enough memory for that model. Try a smaller one.' : /fetch|network|cache.*add|status/i.test(m) ? 'The download stopped. Check your internet connection and try again. It carries on from where it got to.' : 'Claddy\'s AI could not start on this device. Try a smaller model, or restart your browser.', 'ai_error'); } finally { loading = null; }
}
export async function remove(id) { const cfg = await setup(); if (loaded === id) { await engine.unload().catch(() => {}); loaded = ''; } await lib.deleteModelAllInfoInCache(fileId(id), cfg.appConfig); const i = { ...installed() }; delete i[id]; put('meta', 'installed', i); }

const text = (c) => c.map((b) => b.text).join('\n\n');
/** Shortens the conversation to what the model can hold: about 3 characters to a token, leaving room for the answer. */
function fit(messages, chars) {
  const out = []; let left = chars;
  for (let i = messages.length - 1; i >= 0; i--) { let t = text(messages[i].content); if (t.length > left) { if (out.length) break; t = t.slice(0, left - 60) + '\n[The rest was too long to include.]'; } out.unshift({ role: messages[i].role, content: t }); left -= t.length; }
  while (out[0]?.role === 'assistant') out.shift(); return out;
}
/** Hides the model's private notes, which arrive between <think> tags. */
function noThoughts(onText) { let buf = '', inside = false, begun = false; return (t) => { buf += t; for (;;) { if (inside) { const i = buf.indexOf('</think>'); if (i < 0) { buf = buf.slice(-8); return; } buf = buf.slice(i + 8); inside = false; } const i = buf.indexOf('<think>'); if (i >= 0) { const s = buf.slice(0, i); if (s.trim()) { begun = true; onText(s); } buf = buf.slice(i + 7); inside = true; continue; } let k = 0; for (let n = Math.min(6, buf.length); n; n--) if ('<think>'.startsWith(buf.slice(-n))) { k = n; break; } let s = buf.slice(0, buf.length - k); buf = buf.slice(buf.length - k); if (!begun) s = s.trimStart(); if (s) { begun = true; onText(s); } return; } }; }

async function onDevice({ model, system, messages, maxTokens, signal, onText, onStatus }) {
  const before = line; let release; line = new Promise((r) => { release = r; }); await before; // one answer at a time
  try {
    if (signal?.aborted) throw new DOMException('Stopped', 'AbortError');
    const e = await start(model.id, (p) => onStatus(`${p.text}${p.share > 0 && p.share < 1 ? ` ${Math.round(p.share * 100)}%` : ''}`)); onStatus('Thinking');
    const win = DEVICE[model.id].window, room = Math.min(maxTokens, Math.floor(win * 0.55)), stop = () => e.interruptGenerate(); signal?.addEventListener('abort', stop);
    let out = '', end = 'end'; const push = noThoughts((t) => { out += t; onText(t); });
    try {
      await e.resetChat();
      const s = await e.chat.completions.create({ messages: [{ role: 'system', content: system }, ...fit(messages, Math.max(1500, (win - room) * 3 - system.length))], stream: true, max_tokens: room, temperature: 0.6, top_p: 0.95, extra_body: { enable_thinking: false } });
      for await (const c of s) { const x = c.choices[0]; if (x?.delta?.content) push(x.delta.content); if (x?.finish_reason === 'length') end = 'length'; }
    } catch (x) { if (signal?.aborted) throw new DOMException('Stopped', 'AbortError'); console.error('[ai]', x); loaded = ''; throw new AppError(502, /context|token/i.test(String(x?.message)) ? 'That is too long for the AI on this device. Try something shorter.' : 'Claddy\'s AI stopped unexpectedly. Try again, or choose a smaller model.', 'ai_error'); } finally { signal?.removeEventListener('abort', stop); }
    if (signal?.aborted) throw new DOMException('Stopped', 'AbortError');
    return { text: out, stop: end };
  } finally { release(); }
}
async function onServer({ system, messages, signal, onText }) {
  const s = server(); let r;
  try { r = await fetch(s.base.replace(/\/+$/, '') + '/chat/completions', { method: 'POST', signal, headers: { 'Content-Type': 'application/json', ...(s.key && { Authorization: `Bearer ${s.key}` }) }, body: JSON.stringify({ model: s.model, stream: true, messages: [{ role: 'system', content: system }, ...fit(messages, 200000)] }) }); } catch (e) { if (signal?.aborted) throw e; throw new AppError(502, 'Your AI server could not be reached. Check that it is running and that it allows this website.', 'ai_error'); }
  if (!r.ok) throw new AppError(502, r.status === 404 ? `Your AI server does not have a model called "${s.model}".` : r.status === 401 || r.status === 403 ? 'Your AI server refused the request. Check its access settings.' : `Your AI server answered with an error (${r.status}).`, 'ai_error');
  const rd = r.body.getReader(), dec = new TextDecoder(); let buf = '', out = '', end = 'end'; const push = noThoughts((t) => { out += t; onText(t); });
  for (;;) { const { done, value } = await rd.read(); if (done) break; buf += dec.decode(value, { stream: true }); let i; while ((i = buf.indexOf('\n')) >= 0) { const l = buf.slice(0, i).trim(); buf = buf.slice(i + 1); if (!l.startsWith('data:') || l === 'data: [DONE]') continue; let e; try { e = JSON.parse(l.slice(5)); } catch { continue; } if (e.error) throw new AppError(502, 'Your AI server stopped part-way. Please try again.', 'ai_error'); const c = e.choices?.[0]; if (c?.delta?.content) push(c.delta.content); if (c?.finish_reason === 'length') end = 'length'; } }
  return { text: out, stop: end };
}
/** messages: [{ role, content: [{ type: 'text', text }] }]. Resolves { text, stop }. */
export const ask = (o) => { const q = { maxTokens: 3000, onText() {}, onStatus() {}, ...o }; return q.model.kind === 'server' ? onServer(q) : onDevice(q); };
export async function makePicture(prompt, size) {
  let r; try { r = await fetch(CONFIG.imageServer.replace(/\/+$/, '') + '/images/generations', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ model: CONFIG.imageServerModel, prompt, size, n: 1, response_format: 'b64_json' }) }); } catch { throw new AppError(502, 'Your picture server could not be reached.'); }
  const d = r.ok && (await r.json()).data?.[0]; if (!d?.b64_json) throw new AppError(502, 'Your picture server did not return a picture.');
  return new Blob([Uint8Array.from(atob(d.b64_json), (c) => c.charCodeAt(0))], { type: 'image/png' });
}
