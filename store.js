// Saves all work in this browser (IndexedDB). Everything is also held in memory, so pages open instantly.
import { uid } from './common.js';

const TABLES = ['projects', 'files', 'versions', 'conversations', 'messages', 'items', 'uploads', 'meta'];
export const T = Object.fromEntries(TABLES.map((t) => [t, new Map()]));
export const blobs = new Map(); // id -> Uint8Array (project files) or Blob (uploads)
export let durable = false;
let db = null, queue = [], writing = null, lastError = null;
const me = uid(), bc = 'BroadcastChannel' in window ? (() => { try { return new BroadcastChannel('claddy-online'); } catch { return null; } })() : null;

const open = () => new Promise((ok, no) => { const r = indexedDB.open('claddy-ai', 1); r.onupgradeneeded = () => { r.result.createObjectStore('rows'); r.result.createObjectStore('blobs'); }; r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); r.onblocked = () => no(new Error('blocked')); });
const readAll = (name, each) => new Promise((ok, no) => { const r = db.transaction(name).objectStore(name).openCursor(); r.onsuccess = () => { const c = r.result; if (!c) return ok(); each(c.key, c.value); c.continue(); }; r.onerror = () => no(r.error); });
export async function load() {
  try {
    // Some browsers never answer when saving is blocked, so the app opens anyway after a few seconds.
    const steps = (async () => { db = await open(); await readAll('rows', (k, v) => { const i = k.indexOf('/'); T[k.slice(0, i)]?.set(k.slice(i + 1), v); }); await readAll('blobs', (k, v) => blobs.set(k, v)); })();
    steps.catch(() => {}); await Promise.race([steps, new Promise((_, no) => setTimeout(() => no(new Error('timeout')), 8000))]);
    durable = true; try { navigator.storage?.persist?.().catch(() => {}); } catch { /* fine */ }
    sweep();
  } catch (e) { db = null; console.warn('Work cannot be saved in this browser:', e?.message || e); }
}
function write(op) { queue.push(op); bc?.postMessage({ from: me, op }); }
bc?.addEventListener('message', (e) => { if (e.data?.from === me) return; const { s, k, v } = e.data.op, i = k.indexOf('/'); if (s === 'blobs') { if (v === undefined) blobs.delete(k); else blobs.set(k, v); } else { const t = T[k.slice(0, i)]; if (v === undefined) t?.delete(k.slice(i + 1)); else t?.set(k.slice(i + 1), v); } });
export const put = (t, id, row) => { T[t].set(id, row); write({ s: 'rows', k: `${t}/${id}`, v: row }); return row; };
export const del = (t, id) => { if (T[t].delete(id)) write({ s: 'rows', k: `${t}/${id}` }); };
export const putBlob = (data) => { const id = uid(); blobs.set(id, data); write({ s: 'blobs', k: id, v: data }); return id; };
/** Finishes when everything changed so far is really on disk. */
export async function saved() {
  if (writing) await writing;
  if (db && queue.length) {
    const ops = queue; queue = [];
    writing = new Promise((ok) => { let tx; const bad = (e) => { lastError = e; queue = ops.concat(queue); ok(); }; try { tx = db.transaction(['rows', 'blobs'], 'readwrite'); for (const o of ops) { const st = tx.objectStore(o.s); if (o.v === undefined) st.delete(o.k); else st.put(o.v, o.k); } } catch (e) { return bad(e); } tx.oncomplete = () => { lastError = null; ok(); }; tx.onabort = tx.onerror = () => bad(tx.error); });
    await writing; writing = null;
  } else if (!db) queue = [];
  if (lastError) { const full = lastError.name === 'QuotaExceededError'; throw Object.assign(new Error(full ? 'This browser has no room left. Delete some files or projects, then try again.' : 'Your browser could not save that. Please try again.'), { status: 507, code: 'storage' }); }
}
/** Removes stored file contents that nothing refers to any more. */
function sweep() { const used = new Set(); for (const f of T.files.values()) used.add(f.blob); for (const f of T.uploads.values()) used.add(f.blob); for (const v of T.versions.values()) for (const f of v.manifest) used.add(f.blob); for (const k of [...blobs.keys()]) if (!used.has(k)) { blobs.delete(k); write({ s: 'blobs', k }); } }
export async function wipe() { for (const t of TABLES) for (const id of [...T[t].keys()]) del(t, id); for (const k of [...blobs.keys()]) { blobs.delete(k); write({ s: 'blobs', k }); } await saved(); }
let last = 0; export const now = () => (last = Math.max(Date.now(), last + 1));
