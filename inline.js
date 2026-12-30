// Combines a project into one HTML file for the "single HTML file" download.
import { extOf, mimeOf } from './common.js';

const folder = (p) => p.split('/').slice(0, -1);
const joinPath = (dir, ref) => { const out = [...dir]; for (const s of ref.split('/')) { if (s === '..') out.pop(); else if (s && s !== '.') out.push(s); } return out.join('/'); };

export function singleHtml(read, listAll, page = 'index.html') {
  const warnings = [], used = new Set([page]);
  const load = (from, ref) => {
    if (!ref || /^(?:[a-z][a-z0-9+.-]*:|\/\/|#)/i.test(ref)) return null;
    let p; try { p = joinPath(folder(from), decodeURIComponent(ref.replace(/[?#].*$/, ''))); } catch { return null; }
    const d = read(p); if (!d) { warnings.push(`Missing file: ${ref}`); return null; }
    used.add(p); return { p, d };
  };
  const dataUri = (f) => `data:${mimeOf(f.p).replace('; ', ';')};base64,${f.d.toString('base64')}`;
  const css = (text, from, depth = 0) => text
    .replace(/@import\s+(?:url\()?\s*["']?([^"')\s;]+)["']?\s*\)?\s*;/g, (m, r) => { const f = depth < 5 && load(from, r); return f ? css(f.d.toString('utf8'), f.p, depth + 1) : m; })
    .replace(/url\(\s*(["']?)([^"')]+)\1\s*\)/g, (m, q, r) => { const f = load(from, r.trim()); return f ? `url("${dataUri(f)}")` : m; });
  const attr = (tag, n) => { const m = tag.match(new RegExp(`\\s${n}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i')); return m && (m[1] ?? m[2] ?? m[3]); };
  const home = read(page); if (!home) return null;
  const late = [];
  let html = home.toString('utf8')
    .replace(/<link\b[^>]*>/gi, (t) => {
      const f = /\bstylesheet\b/i.test(attr(t, 'rel') || '') && load(page, attr(t, 'href')); const media = attr(t, 'media');
      if (f) return `<style${media ? ` media="${media}"` : ''}>\n${css(f.d.toString('utf8'), f.p).replace(/<\/style/gi, '<\\/style')}\n</style>`;
      const icon = /\bicon\b/i.test(attr(t, 'rel') || '') && load(page, attr(t, 'href')); return icon ? t.replace(attr(t, 'href'), dataUri(icon)) : t;
    })
    .replace(/<script\b([^>]*)>\s*<\/script>/gi, (t, a) => {
      const f = load(page, attr(t, 'src')); if (!f) return t;
      const js = f.d.toString('utf8').replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--');
      if (/^\s*import\s[^(]*from\s*["']\./m.test(js)) warnings.push(`${f.p} loads other script files, which only works in the ZIP version.`);
      const isDeferred = !/type\s*=\s*["']?module/i.test(a) && /\s(?:defer|async)\b/i.test(a);
      const rest = a.replace(/\ssrc\s*=\s*(?:"[^"]*"|'[^']*'|\S+)/i, '').replace(/\s(?:defer|async)\b(?:="[^"]*")?/gi, '');
      const out = `<script${rest}>\n${js}\n</script>`;
      if (isDeferred) { late.push(out); return ''; } // "defer" has no effect on inline scripts, so they move to the end of the page
      return out;
    })
    .replace(/<(?:img|source|video|audio|image)\b[^>]*>/gi, (t) => t.replace(/(\s(?:src|poster|href)\s*=\s*)(["'])([^"']+)\2/gi, (m, a, q, r) => { const f = load(page, r); return f ? `${a}${q}${dataUri(f)}${q}` : m; }));
  if (late.length) { const at = html.toLowerCase().lastIndexOf('</body>'); html = at < 0 ? html + late.join('\n') : html.slice(0, at) + late.join('\n') + '\n' + html.slice(at); }
  const pages = listAll.filter((p) => /^html?$/.test(extOf(p)) && p !== page);
  if (pages.length) warnings.push(`This project has ${pages.length} more page(s) (${pages.slice(0, 3).join(', ')}). Links to them only work in the ZIP version.`);
  return { html, warnings: [...new Set(warnings)] };
}
