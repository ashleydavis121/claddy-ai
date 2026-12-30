// Shows a customer's project safely: it runs in a sealed frame that cannot reach Claddy AI or saved work.
import { singleHtml } from './inline.js';

export const SANDBOX = 'allow-scripts allow-forms allow-modals allow-popups allow-popups-to-escape-sandbox allow-downloads allow-pointer-lock';
// Runs inside the project page: gives it temporary storage, makes links work and reports errors to the preview.
const HELPER = `<script>(function(){function m(){var d={};return{getItem:function(k){return Object.prototype.hasOwnProperty.call(d,k)?d[k]:null},setItem:function(k,v){d[k]=String(v)},removeItem:function(k){delete d[k]},clear:function(){d={}},key:function(i){return Object.keys(d)[i]||null},get length(){return Object.keys(d).length}}}
["localStorage","sessionStorage"].forEach(function(n){try{window[n].length}catch(e){try{Object.defineProperty(window,n,{value:m(),configurable:true})}catch(x){}}});
function s(o){o.claddyPreview=1;try{parent.postMessage(o,"*")}catch(e){}}
addEventListener("error",function(e){s({message:String(e.message||"Could not load a file").slice(0,500)})},true);addEventListener("unhandledrejection",function(e){s({message:String(e.reason&&e.reason.message||e.reason).slice(0,500)})});var c=console.error;console.error=function(){s({message:[].slice.call(arguments).join(" ").slice(0,500)});c.apply(console,arguments)};
addEventListener("click",function(e){var a=e.target.closest&&e.target.closest("a[href]");if(!a||e.defaultPrevented)return;var h=a.getAttribute("href");if(h.charAt(0)==="#"){e.preventDefault();var t=h.length>1?document.getElementById(decodeURIComponent(h.slice(1))):document.documentElement;if(t)t.scrollIntoView({behavior:"smooth"});return}if(!/^([a-z][a-z0-9+.-]*:|\\/\\/)/i.test(h)){e.preventDefault();s({page:h})}else if(/^https?:/i.test(h)&&!a.target)a.target="_blank"});})();<\/script>`;
export function pageHtml(read, list, page = 'index.html') {
  const r = singleHtml(read, list, page);
  if (!r) return `<!doctype html><meta charset="utf-8"><body style="font:18px system-ui;display:grid;place-items:center;min-height:90vh;color:#4b3f70;text-align:center">${page === 'index.html' ? 'This project does not have an index.html page yet.' : 'This project has no page with that name.'}`;
  const at = r.html.match(/<head\b[^>]*>/i) || r.html.match(/<html\b[^>]*>/i) || r.html.match(/^\s*<!doctype[^>]*>/i), i = at ? at.index + at[0].length : 0;
  return r.html.slice(0, i) + HELPER + r.html.slice(i);
}
/** Works out which project file a link points to. */
export const linkedPage = (from, href) => { const out = from.split('/').slice(0, -1); for (const s of decodeURIComponent(href.replace(/[?#].*$/, '')).split('/')) { if (s === '..') out.pop(); else if (s && s !== '.') out.push(s); } const p = out.join('/'); return !p || href.endsWith('/') ? (p ? p + '/' : '') + 'index.html' : /\.\w+$/.test(p) ? p : p + '.html'; };
