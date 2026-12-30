// Moves between pages. On your own website it uses the address bar (#/chat). Inside claude.ai the address bar
// belongs to claude.ai, so the current page is remembered for this browser tab instead.
import { embedded } from './online/env.js';

const KEY = 'claddy-page', listeners = [];
let here = embedded ? (() => { try { return sessionStorage.getItem(KEY) || ''; } catch { return ''; } })() : '';
const keep = (h) => { here = h; try { sessionStorage.setItem(KEY, h); } catch { /* fine */ } };
const tell = () => listeners.forEach((f) => f());
export const nav = {
  get hash() { return embedded ? here : location.hash; },
  go(h) { if (!embedded) { location.hash = h; return; } if (h === here) return; keep(h); tell(); },
  replace(h) { if (embedded) keep(h); else history.replaceState(null, '', h); },
  onChange(f) { listeners.push(f); },
};
if (embedded) document.addEventListener('click', (e) => {
  const a = e.target.closest?.('a[href^="#/"]'); if (!a || e.defaultPrevented) return;
  e.preventDefault(); nav.go(a.getAttribute('href'));
}); else addEventListener('hashchange', tell);
