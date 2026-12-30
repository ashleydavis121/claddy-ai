// The optional Live Preview workspace: chat on the left, the real project on the right.
import { nav } from '../nav.js';
import { api, putRaw, refreshMe, store } from '../api.js';
import { fullscreen } from '../app.js';
import { ago, askText, autosave, btn, busy, bytes, confirmBox, download, go, h, icon, iconBtn, menu, modal, oops, pickFiles, seg, toast } from '../ui.js';
import { chatPanel } from '../chatpanel.js';
import { deliver } from '../deliver.js';
import { linkedPage, previewPage } from '../online/backend.js';
import { embedded } from '../online/env.js';
import { SANDBOX } from '../online/preview.js';

const SIZES = { desktop: [1280, 0], tablet: [820, 1180], mobile: [390, 844] };
export default async function ({ id, q }) {
  let proj = id ? await api('GET', '/projects/' + id) : null, conv = proj?.conversationId ? await api('GET', '/conversations/' + proj.conversationId) : null; const pending = store.pending; store.pending = null;
  let page = 'index.html', device = 'desktop', tab = 'preview', open = null, gone = false, reloadT; const problems = [];
  const templates = proj ? [] : await api('GET', '/templates');

  /* ----- chat ----- */
  const chat = chatPanel({
    live: true, conversationId: conv?.id, placeholder: 'Message Claddy AI...', projectId: () => proj?.id,
    ensureProject: async (text) => { await saver.flush(); if (!proj) await adopt(await api('POST', '/projects', { name: nameFrom(text) })); return proj.id; },
    onConversation: (c) => { conv = { id: c }; }, onFile: (f) => { if (f.action !== 'failed') { reload(600); if (open?.path === f.path && f.action !== 'removed') openFile(f.path); } }, onFinish: () => { if (!gone) sync().catch(oops); }, onRestored: () => sync(true).catch(oops),
  });
  const nameFrom = (t = '') => { const s = t.replace(/^(please\s+)?(can you\s+)?(build|create|make|design)\s+(me\s+)?(an?\s+)?/i, '').replace(/[.!?\n][\s\S]*$/, '').slice(0, 48).trim(); return s ? s[0].toUpperCase() + s.slice(1) : 'My project'; };
  async function adopt(p) { proj = { files: [], ...p }; nav.replace(`#/live/${p.id}`); refreshMe(); await sync(true); }

  /* ----- preview ----- */
  const frame = h('iframe', { title: 'Live preview of your project', sandbox: SANDBOX }), shell = h('div', { class: 'device' }, frame), stage = h('div', { class: 'stage' }, shell);
  const fit = () => {
    const [w, ht] = SIZES[device], W = stage.clientWidth, H = stage.clientHeight; if (!W || !H) return; const b = device === 'desktop' ? 8 : 20;
    const vw = device === 'desktop' ? Math.max(w, W - b) : w, k = device === 'desktop' ? (W - b) / vw : Math.min(1, (W - b) / vw, (H - b) / ht), vh = device === 'desktop' ? (H - b) / k : ht;
    Object.assign(frame.style, { width: vw + 'px', height: vh + 'px', transform: `scale(${k})` }); Object.assign(shell.style, { width: vw * k + b + 'px', height: vh * k + b + 'px' }); shell.className = 'device ' + device;
  };
  const ro = new ResizeObserver(fit); ro.observe(stage);
  const reload = (ms = 0) => { clearTimeout(reloadT); reloadT = setTimeout(() => { if (gone || !proj?.files) return; problems.length = 0; drawProblems(); frame.srcdoc = previewPage(proj.id, page); }, ms); };
  const onMsg = (e) => { if (e.source !== frame.contentWindow || !e.data?.claddyPreview) return; if (e.data.page) { page = linkedPage(page, String(e.data.page)); reload(); return; } const m = String(e.data.message); if (!problems.includes(m) && problems.length < 20) problems.push(m); drawProblems(); };
  addEventListener('message', onMsg);
  const probs = h('div', { class: 'probs', hidden: true });
  function drawProblems() { probs.hidden = !problems.length; if (problems.length) probs.replaceChildren(icon('alert'), h('span', { class: 'grow trunc', title: problems.join('\n') }, `${problems.length} problem${problems.length > 1 ? 's' : ''} in the page: ${problems[0]}`), btn('Ask Claddy to fix', null, () => { chat.fill(`Please fix these errors in the preview:\n${problems.join('\n')}`); setView('chat'); }, 'small')); }

  /* ----- code ----- */
  const files = h('ul', { class: 'tree', 'aria-label': 'Project files' }), area = h('textarea', { class: 'codebox', spellcheck: 'false', autocapitalize: 'off', 'aria-label': 'File contents', wrap: 'off' }), gutter = h('pre', { class: 'gutter', 'aria-hidden': 'true' }), fname = h('strong', { class: 'grow trunc' });
  const saver = autosave(async () => { if (!open || !proj) return; const { path } = open, text = area.value; await putRaw('PUT', `/projects/${proj.id}/file?path=${encodeURIComponent(path)}`, text, 'text/plain'); reload(150); refreshMe(); });
  const lines = () => { gutter.textContent = Array.from({ length: area.value.split('\n').length }, (_, i) => i + 1).join('\n'); };
  area.addEventListener('input', () => { lines(); saver.mark(); }); area.addEventListener('scroll', () => { gutter.scrollTop = area.scrollTop; });
  area.addEventListener('keydown', (e) => { if (e.key === 'Tab' && !e.shiftKey && !e.ctrlKey) { e.preventDefault(); area.setRangeText('  ', area.selectionStart, area.selectionEnd, 'end'); area.dispatchEvent(new Event('input')); } if (e.key === 'Escape') files.querySelector('button')?.focus(); if (e.key === 's' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); saver.flush().then(() => toast('Saved')); } });
  async function openFile(path) {
    await saver.flush(); const f = proj.files.find((x) => x.path === path);
    try { if (f && !f.text) { open = null; area.value = ''; area.disabled = true; area.placeholder = 'This is not a text file, so it cannot be edited here.'; fname.textContent = path; } else { const r = await api('GET', `/projects/${proj.id}/file?path=${encodeURIComponent(path)}`); open = { path }; area.disabled = false; area.value = r.text; fname.textContent = path; } } catch (e) { return oops(e); }
    lines(); area.scrollTop = 0; for (const b of files.querySelectorAll('button[data-p]')) b.classList.toggle('on', b.dataset.p === path);
  }
  function drawTree() {
    const cur = open?.path; files.replaceChildren(...proj.files.map((f) => { const m = iconBtn(`Options for ${f.path}`, 'more', () => menu(m, [['Rename', 'edit', () => rename(f.path)], ['Download', 'download', () => download(`/projects/${proj.id}/file?download&path=${encodeURIComponent(f.path)}`).catch(oops)], ['Delete', 'trash', () => del(f.path), true]])); return h('li', {}, h('button', { type: 'button', 'data-p': f.path, class: f.path === cur ? 'on' : '', onclick: () => openFile(f.path), title: `${f.path} (${bytes(f.size)})` }, f.path), m); }));
    if (!proj.files.length) files.append(h('li', { class: 'soft small' }, 'No files yet.'));
  }
  const rename = async (path) => { const to = await askText('Rename file', 'File name', path); if (!to || to === path) return; try { await saver.flush(); const r = await api('POST', `/projects/${proj.id}/rename-file`, { from: path, to }); if (open?.path === path) open.path = r.path; await sync(); } catch (e) { oops(e); } };
  const del = async (path) => { if (!(await confirmBox(`Delete ${path}?`, 'You can bring it back later from Versions.'))) return; try { await saver.flush(); await api('DELETE', `/projects/${proj.id}/file?path=${encodeURIComponent(path)}`); if (open?.path === path) { open = null; area.value = ''; fname.textContent = ''; } await sync(); } catch (e) { oops(e); } };
  const newFile = async () => { const n = await askText('New file', 'File name, for example about.html', '', 'Create'); if (!n) return; try { const r = await putRaw('PUT', `/projects/${proj.id}/file?new&path=${encodeURIComponent(n)}`, ''); await sync(); openFile(r.path); } catch (e) { oops(e); } };
  const addFiles = async () => { try { for (const f of await pickFiles('', true)) { const n = f.name.replace(/[^\w.-]+/g, '-'), pic = /^image\//.test(f.type); await putRaw('PUT', `/projects/${proj.id}/file?path=${encodeURIComponent((pic ? 'images/' : '') + n)}`, f); } await sync(); toast('Files added to the project'); } catch (e) { oops(e); } };
  const code = h('div', { class: 'codeview', hidden: true }, h('div', { class: 'treewrap' }, h('div', { class: 'row tight' }, h('strong', { class: 'grow' }, 'Files'), iconBtn('New file', 'plus', newFile), iconBtn('Add files from your computer', 'upload', addFiles)), files), h('div', { class: 'editor' }, h('div', { class: 'row tight ehead' }, fname, saver.el), h('div', { class: 'edwrap' }, gutter, area)));

  /* ----- project bar ----- */
  const pname = h('button', { type: 'button', class: 'pname trunc', title: 'Rename project', onclick: async () => { const n = await askText('Rename project', 'Project name', proj.name); if (n) try { proj.name = (await api('PATCH', '/projects/' + proj.id, { name: n })).name; pname.textContent = proj.name; } catch (e) { oops(e); } } });
  const save = busy(async () => { const label = await askText('Save this version', 'Give it a name so you can find it again', 'My version ' + new Date().toLocaleDateString()); if (!label) return; await saver.flush(); await api('POST', `/projects/${proj.id}/versions`, { label }); toast('Project saved. You can return to this version at any time.'); });
  const versions = busy(async () => {
    await saver.flush(); const list = await api('GET', `/projects/${proj.id}/versions`);
    const d = modal('Versions', [h('p', { class: 'soft' }, 'Claddy keeps a copy before each AI change. Restoring one also saves how things are now.'), h('div', { class: 'list' }, list.map((v) => h('div', { class: 'li' }, h('span', { class: 'grow' }, h('strong', {}, v.label), h('span', { class: 'soft small block' }, `${ago(v.created)}, ${v.files} file${v.files === 1 ? '' : 's'}`)), btn('Restore', 'undo', busy(async () => { await api('POST', `/projects/${proj.id}/versions/${v.id}/restore`); d.close(); await sync(true); toast('Version restored'); }), 'small'))), !list.length && h('p', { class: 'soft' }, 'No versions yet.'))]);
  });
  const bar = h('div', { class: 'pbar' }, icon('folder', 'pic'), pname, h('span', { class: 'grow' }), btn('Versions', 'recent', versions, 'small'), btn('Save project', 'save', save, 'small'), btn('Finish & deliver', 'package', busy(async () => { await saver.flush(); deliver(proj); }), 'small gold'));

  /* ----- choose what to build ----- */
  const starter = h('div', { class: 'starter' }, h('h2', {}, 'Your project will appear here'), h('p', { class: 'soft' }, 'Tell Claddy what you want in the chat, or begin with a ready-made starter. They work without AI too.'),
    h('div', { class: 'tpls' }, templates.map((t) => h('button', { type: 'button', class: 'tpl', onclick: busy(async () => { await adopt(await api('POST', '/projects', { template: t.id })); toast(`${t.name} is ready to edit`); }) }, h('span', { class: 'sw', style: { background: `linear-gradient(120deg, ${t.colours.join(', ')})` } }), h('strong', {}, t.name), h('span', { class: 'soft small' }, t.about)))),
    h('p', { class: 'small' }, h('a', { href: '#/projects' }, 'Open one of your saved projects')));

  /* ----- layout ----- */
  const pill = h('span', { class: 'livepill' }, icon('eye'), 'Live Preview'), mode = seg([['preview', 'Preview', 'desktop'], ['code', 'Code', 'code']], 'preview', (v) => { tab = v; draw(); if (v === 'code' && !open && proj?.files.length) openFile((proj.files.find((f) => f.path === 'index.html') || proj.files[0]).path); if (v === 'preview') saver.flush().then(() => reload()); }, 'Preview or code');
  const devices = seg([['desktop', 'Desktop', 'desktop'], ['tablet', 'Tablet', 'tablet'], ['mobile', 'Mobile', 'mobile']], 'desktop', (v) => { device = v; fit(); }, 'Screen size');
  const tools = h('div', { class: 'devbar' }, devices, h('i'), h('div', { class: 'seg' }, h('button', { type: 'button', onclick: () => { page = 'index.html'; saver.flush().then(() => reload()); } }, icon('refresh'), h('span', {}, 'Refresh')), !embedded && h('button', { type: 'button', onclick: async () => { const w = window.open('', '_blank'); await saver.flush(); if (w) { w.opener = null; w.location = new URL('view.html#t.' + proj.id, location.href).href; } } }, icon('external'), h('span', {}, 'Open in New Tab'))));
  const right = h('section', { class: 'panel lp', 'aria-label': 'Live Preview' }, h('div', { class: 'phead' }, icon('eye', 'pic'), h('h2', { class: 'grow' }, h('span', { class: 'lpt' }, 'Live Preview'), pill), mode, iconBtn('Full-screen preview', 'full', () => fullscreen(right), 'boxed')), tools, probs, h('div', { class: 'lpbody' }, stage, code, starter), bar);
  const left = h('section', { class: 'panel lc', 'aria-label': 'Chat' }, h('div', { class: 'phead' }, icon('chat', 'pic'), h('h2', { class: 'grow trunc' }, 'Chat with Claddy AI'), iconBtn('Copy conversation', 'copy', () => chat.copyAll()), iconBtn('Make chat wider', 'expand', () => grid.classList.toggle('widechat')), iconBtn('Close Live Preview and return to chat', 'x', () => close())), chat.el);
  const close = () => { if (chat.busy()) return toast('Claddy is still building. Press Stop first, or wait a moment.', 'info'); go(conv?.id ? `#/chat/${conv.id}` : '#/chat'); };
  const views = seg([['chat', 'Chat', 'chat'], ['preview', 'Preview', 'eye']], 'chat', (v) => setView(v), 'Show'); const grid = h('div', { class: 'lgrid', 'data-view': 'chat' }, left, right);
  const setView = (v) => { grid.dataset.view = v; views.set(v); requestAnimationFrame(fit); };
  const hero = h('div', { class: 'hero' }, h('img', { class: 'dragon', src: './assets/img/claddy-hero.webp', alt: 'Claddy the purple dragon giving a thumbs up', width: 1389, height: 433 }), h('div', { class: 'htext' }, h('p', { class: 'hbig' }, 'Build · Create · Preview · Refine'), h('p', {}, 'Chat with Claddy AI and see your work build in real time.')), h('a', { class: 'btn big homeb', href: '#/home' }, icon('home'), 'Back to Home'));
  function draw() { const has = !!proj; starter.hidden = has; stage.hidden = !has || tab !== 'preview'; code.hidden = !has || tab !== 'code'; bar.hidden = tools.hidden = !has; pill.hidden = !has; for (const b of mode.children) b.disabled = !has; if (has) { pname.textContent = proj.name; drawTree(); } fit(); }
  async function sync(reopen) { proj = await api('GET', '/projects/' + proj.id); if (gone) return; if (open && !proj.files.some((f) => f.path === open.path)) { open = null; area.value = ''; fname.textContent = ''; lines(); } else if (reopen && open) await openFile(open.path); draw(); reload(); }
  chat.draw(conv?.messages || []); draw();
  return {
    title: 'Live Preview Workspace', cls: 'livepage', el: h('div', { class: 'live' }, hero, h('div', { class: 'viewsw' }, views), grid),
    ready() { fit(); if (proj) reload(); chat.down(); if (q.get('deliver') && proj) deliver(proj); if (pending?.text) { if (pending.send) chat.submit(pending.text); else chat.fill(pending.text); } },
    async destroy() { gone = true; clearTimeout(reloadT); ro.disconnect(); removeEventListener('message', onMsg); chat.destroy(); await saver.stop(); },
  };
}
