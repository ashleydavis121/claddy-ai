// Turns the AI's streamed answer into real project files while it is still arriving.
import { extOf, fail } from './common.js';

export function cleanPath(p) {
  const s = String(p || '').trim().replace(/\\/g, '/').replace(/^(\.?\/)+/, '').replace(/\/{2,}/g, '/');
  if (!s || s.length > 200 || s.endsWith('/') || /[\u0000-\u001f<>:"|?*#%]/.test(s) || s.split('/').some((x) => x === '..' || x === '.' || !x.trim())) fail(400, `"${String(p).slice(0, 80)}" is not a usable file name.`);
  return s;
}
export const TEXT_EXT = new Set(['html', 'htm', 'css', 'js', 'mjs', 'json', 'txt', 'md', 'svg', 'xml', 'csv', 'webmanifest', 'ts', 'jsx', 'tsx', 'py', 'yml', 'yaml', '']);
export const isText = (p) => TEXT_EXT.has(extOf(p));

/** What Claddy is told when building. Open models do best with ordinary code blocks. */
export const BUILD_PROMPT = `You are Claddy AI, a friendly purple dragon who builds web pages. Start with one short friendly sentence. Then give the complete code.
Rules:
- Write each file in its own code block. On the line before a block write FILE: and the file name, for example FILE: index.html
- For a new project write one file, index.html, with the CSS in a <style> tag and the JavaScript in a <script> tag.
- When changing a project, give the complete new version of only the files that change.
- Use plain HTML, CSS and JavaScript. No outside links, libraries or pictures; use CSS and simple inline SVG.
- Make it colourful, responsive and complete. Every button must work.
- After the code, say in one sentence what you made.`;
/** Reads "FILE: name" + code block answers. Text goes to onText; files go to onStart and onFile. */
export class BlockParser {
  constructor(h, files) { this.h = h; this.files = files; this.buf = ''; this.path = null; this.next = null; this.body = []; }
  guess(lang) { const f = (x, d) => this.files().find((p) => extOf(p) === x) || d; return { html: 'index.html', htm: 'index.html', css: f('css', 'css/style.css'), js: f('js', 'js/script.js'), javascript: f('js', 'js/script.js') }[lang]; }
  push(s) { this.buf += s; let i; while ((i = this.buf.indexOf('\n')) >= 0) { this.line(this.buf.slice(0, i)); this.buf = this.buf.slice(i + 1); } }
  line(l) {
    const f = l.match(/^\s*`{3,}\s*([\w+-]*)/);
    if (this.path) { if (f && !f[1]) { this.h.onFile(this.path, this.body.join('\n') + '\n'); this.path = null; this.body = []; } else this.body.push(l); return; }
    const n = l.match(/^\W*FILE:?\W*\s*([\w./-]+\.\w+)\W*$/i); if (n) { this.next = n[1]; return; }
    if (f) { const p = this.next || this.guess(f[1].toLowerCase()); this.next = null; if (p) { this.path = p; this.body = []; this.h.onStart('file', p); return; } }
    this.h.onText(l + '\n');
  }
  end() { if (this.buf) { this.line(this.buf); this.buf = ''; } if (!this.path) return null; if (/<\/html>\s*$/i.test(this.body.join('\n'))) { this.h.onFile(this.path, this.body.join('\n') + '\n'); return null; } return this.path; }
}
