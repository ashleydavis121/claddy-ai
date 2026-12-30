// Reads the text out of uploaded files so it can be analysed.
import { extOf } from './common.js';
import { readZip } from './zip.js';

const un = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16))).replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(+d)).replace(/&amp;/g, '&');
const TEXT = new Set('txt md csv tsv json html htm css js mjs ts tsx jsx xml svg yml yaml ini log py rb php java c h cpp cs go rs sh sql toml env rtf srt vtt'.split(' '));

export function xlsxRows(buf) {
  const z = readZip(buf), read = (n) => z.get(n)?.().toString('utf8') || '';
  const shared = [...read('xl/sharedStrings.xml').matchAll(/<si\b[^>]*?(?:\/>|>([\s\S]*?)<\/si>)/g)].map((m) => [...(m[1] || '').replace(/<rPh[\s\S]*?<\/rPh>/g, '').matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/g)].map((t) => un(t[1])).join(''));
  const sheets = [...z.keys()].filter((n) => /^xl\/worksheets\/sheet\d+\.xml$/.test(n)).sort((a, b) => a.match(/\d+/)[0] - b.match(/\d+/)[0]);
  const names = [...read('xl/workbook.xml').matchAll(/<sheet\b[^>]*?name="([^"]*)"/g)].map((m) => un(m[1]));
  return sheets.map((n, i) => {
    const rows = [];
    for (const c of read(n).matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const ref = c[1].match(/\br="([A-Z]+)(\d+)"/); if (!ref || !c[2]) continue;
      const type = c[1].match(/\bt="(\w+)"/)?.[1], v = c[2].match(/<v>([\s\S]*?)<\/v>/)?.[1], f = c[2].match(/<f>([\s\S]*?)<\/f>/)?.[1];
      let val = type === 's' ? shared[+v] : type === 'inlineStr' ? [...c[2].matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/g)].map((t) => un(t[1])).join('') : type === 'b' ? (v === '1' ? 'TRUE' : 'FALSE') : un(v || '');
      const col = [...ref[1]].reduce((a, ch) => a * 26 + ch.charCodeAt(0) - 64, 0) - 1, r = +ref[2] - 1;
      if (r > 20000 || col > 500) continue;
      while (rows.length <= r) rows.push([]);
      while (rows[r].length < col) rows[r].push('');
      rows[r][col] = f ? { v: val, f: '=' + un(f) } : val;
    }
    return { name: names[i] || `Sheet ${i + 1}`, rows };
  });
}
let pdfLib;
/** In the claude.ai copy the PDF reader is one ordinary script, loaded the first time it is needed. */
const onePieceReader = () => new Promise((ok, no) => { const s = document.createElement('script'); s.src = './pdf-reader.js'; s.onload = () => ok(window.CladdyPdf); s.onerror = () => no(new Error('The PDF reader could not load')); document.head.append(s); });
function loadPdf() {
  return (pdfLib ||= (async () => {
    // Only text is read, never drawn, so PDF.js's notes about missing drawing tools are not useful in the log.
    const warn = console.warn, log = console.log; console.warn = console.log = () => {};
    try { if (window.CLADDY_PREVIEW) return await onePieceReader(); const m = await import('../vendor/pdf.js'); m.GlobalWorkerOptions.workerSrc = new URL('../vendor/pdf.worker.js', import.meta.url).href; return m; } finally { console.warn = warn; console.log = log; }
  })());
}
/** Returns { text } or { text:'', note } when the text cannot be read. */
export async function extractText(name, mime, buf) {
  const ext = extOf(name);
  try {
    if (ext === 'docx') return { text: un(readZip(buf).get('word/document.xml')().toString('utf8').replace(/<w:tab\/>/g, '\t').replace(/<w:br\/>/g, '\n').replace(/<\/w:p>/g, '\n').replace(/<[^>]+>/g, '')).trim() };
    if (ext === 'pptx') {
      const z = readZip(buf), n = (s) => +s.match(/(\d+)\.xml$/)[1];
      return { text: [...z.keys()].filter((k) => /^ppt\/slides\/slide\d+\.xml$/.test(k)).sort((a, b) => n(a) - n(b)).map((k, i) => `Slide ${i + 1}\n` + un(z.get(k)().toString('utf8').replace(/<\/a:p>/g, '\n').replace(/<[^>]+>/g, '')).trim()).join('\n\n') };
    }
    if (ext === 'xlsx') return { text: xlsxRows(buf).map((s) => `Sheet: ${s.name}\n` + s.rows.map((r) => Array.from(r, (c) => (c && typeof c === 'object' ? c.v : c ?? '')).join('\t')).join('\n')).join('\n\n') };
    if (ext === 'pdf') {
      const pdfjs = await loadPdf();
      const task = pdfjs.getDocument({ data: new Uint8Array(buf), isEvalSupported: false, disableFontFace: true, useSystemFonts: false, verbosity: 0 }), doc = await task.promise;
      const out = [];
      for (let i = 1; i <= Math.min(doc.numPages, 300); i++) {
        let page = '';
        for (const it of (await (await doc.getPage(i)).getTextContent()).items) page += it.str + (it.hasEOL ? '\n' : '');
        out.push(`Page ${i}\n${page.trim()}`);
      }
      const t = out.join('\n\n'), pages = doc.numPages; await task.destroy();
      return t.replace(/Page \d+/g, '').trim() ? { text: t, pages } : { text: '', pages, note: 'This PDF has no readable text in it (it is probably a scan). An AI model that reads PDFs can still look at it.' };
    }
    if (TEXT.has(ext) || /^text\/|json|xml/.test(mime)) return { text: buf.toString('utf8') };
  } catch (e) { console.error('[files] could not read a', ext, 'file:', e.message); return { text: '', note: 'This file could not be read. It may be damaged or password protected.' }; }
  if (/^image\//.test(mime)) return { text: '', note: 'This is a picture. Claddy AI can look at it when an AI model is connected.' };
  if (/^(audio|video)\//.test(mime)) return { text: '', note: 'This is a recording. Use Audio & Video Tools to transcribe it.' };
  return { text: '', note: 'Claddy AI cannot read text from this kind of file.' };
}
