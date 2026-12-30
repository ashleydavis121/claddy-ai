// The chat itself. Used by the normal chat page and by the Live Preview workspace.
import { api, fileUrl, refreshMe, store, stream, upload } from './api.js';
import { askText, btn, busy, bytes, confirmBox, copyText, download, go, h, icon, iconBtn, listen, menu, modal, needsAI, oops, pickAndUpload, saveBlob, toast } from './ui.js';
import { md } from './markdown.js';

const AV = './assets/img/claddy-avatar.webp';
const EXT = { javascript: 'js', js: 'js', typescript: 'ts', python: 'py', html: 'html', css: 'css', json: 'json', bash: 'sh', shell: 'sh', java: 'java', php: 'php', sql: 'sql', csv: 'csv', markdown: 'md', ruby: 'rb', go: 'go', rust: 'rs', csharp: 'cs', cpp: 'cpp', c: 'c', svg: 'svg', xml: 'xml', yaml: 'yml' };
const stepName = (p) => { const e = p.split('.').pop().toLowerCase(); return /^html?$/.test(e) ? `Creating website structure (${p})` : e === 'css' ? `Adding styling (${p})` : /^m?js$/.test(e) ? `Adding features (${p})` : /^(png|jpe?g|webp|gif|svg)$/.test(e) ? `Adding picture (${p})` : `Writing ${p}`; };

/** Adds Copy / Download / Preview buttons to code blocks and returns the element. */
export function richText(text, { preview = true } = {}) {
  const el = h('div', { class: 'md', innerHTML: md(text) });
  for (const c of el.querySelectorAll('.code')) {
    const code = c.querySelector('code'), lang = (code.dataset.lang || '').toLowerCase(), get = () => code.textContent, bar = c.firstChild;
    bar.append(h('button', { type: 'button', onclick: () => copyText(get()) }, 'Copy'), h('button', { type: 'button', onclick: () => saveBlob(new Blob([get()], { type: 'text/plain' }), `claddy-code.${EXT[lang] || 'txt'}`) }, 'Download'));
    if (preview && (lang === 'html' || /^\s*<!doctype html|^\s*<html/i.test(get()))) bar.append(h('button', { type: 'button', onclick: busy(async () => { const p = await api('POST', '/projects', { name: get().match(/<title>([^<]+)/i)?.[1] || 'From chat', html: get() }); refreshMe(); go(`#/live/${p.id}`); }) }, 'Open in Live Preview'));
  }
  return el;
}
export function chatPanel(o) {
  let conv = o.conversationId || null, attachments = [], web = false, abort = null, stopMic = null, stuck = true;
  const list = h('div', { class: 'msgs', role: 'log', 'aria-label': 'Conversation', tabindex: '0' }), chips = h('div', { class: 'chips' });
  const input = h('textarea', { rows: 1, placeholder: o.placeholder || 'Message Claddy AI...', 'aria-label': 'Message Claddy AI', maxlength: 100000 });
  const mic = iconBtn('Voice typing', 'mic', voice), sendB = h('button', { type: 'button', class: 'sendb', title: 'Send', 'aria-label': 'Send', onclick: () => (abort ? abort.abort() : submit()) }, icon('send'));
  const clip = iconBtn('Add files and more', 'clip', () => menu(clip, [
    ['Attach files', 'file', () => attach('')], ['Attach pictures', 'image', () => attach('image/*')], ['Use a saved prompt', 'star', pickPrompt], [web ? 'Turn Wikipedia look-up off' : 'Look it up on Wikipedia', 'globe', () => { web = !web; drawChips(); }],
  ]));
  const box = h('div', { class: 'composer' }, clip, input, mic, sendB);
  const el = h('div', { class: 'chat' }, list, h('div', { class: 'compose' }, chips, box));

  const grow = () => { input.style.height = 'auto'; input.style.height = Math.min(input.scrollHeight, 200) + 'px'; };
  input.addEventListener('input', grow);
  input.addEventListener('keydown', (e) => { if (e.key !== 'Enter' || e.isComposing) return; const quick = store.me.user.settings.sendOnEnter !== false; if (quick ? !e.shiftKey : e.ctrlKey || e.metaKey) { e.preventDefault(); if (!abort) submit(); } });
  input.addEventListener('paste', (e) => { const f = [...e.clipboardData.files]; if (f.length) { e.preventDefault(); add(f); } });
  el.addEventListener('dragover', (e) => { e.preventDefault(); box.classList.add('drop'); }); el.addEventListener('dragleave', () => box.classList.remove('drop'));
  el.addEventListener('drop', (e) => { e.preventDefault(); box.classList.remove('drop'); add([...e.dataTransfer.files]); });
  list.addEventListener('scroll', () => { stuck = list.scrollHeight - list.scrollTop - list.clientHeight < 80; });
  const down = (force) => { if (force || stuck) list.scrollTop = list.scrollHeight; };

  async function attach(accept) { try { attachments.push(...await pickAndUpload(accept, true)); drawChips(); } catch (e) { oops(e); } input.focus(); }
  async function add(files) { for (const f of files) { try { attachments.push(await upload(f)); drawChips(); } catch (e) { oops(e); } } }
  function drawChips() {
    chips.replaceChildren(...attachments.map((a) => h('span', { class: 'chip' }, /^image\//.test(a.mime) ? h('img', { src: a.url, alt: '' }) : icon('file'), h('span', { class: 'trunc' }, a.name), iconBtn(`Remove ${a.name}`, 'x', () => { attachments = attachments.filter((x) => x !== a); drawChips(); }))), ...(web ? [h('span', { class: 'chip' }, icon('globe'), 'Wikipedia look-up on', iconBtn('Turn Wikipedia look-up off', 'x', () => { web = false; drawChips(); }))] : []));
  }
  async function pickPrompt() {
    try {
      const items = await api('GET', '/items?kind=prompt');
      const d = modal('Saved prompts', items.length ? h('div', { class: 'list' }, items.map((p) => h('button', { type: 'button', class: 'li', onclick: () => { d.close(); input.value = p.data.text; grow(); input.focus(); } }, h('span', { class: 'grow' }, h('strong', {}, p.title), h('span', { class: 'soft small trunc block' }, p.data.text))))) : h('p', {}, 'You have no saved prompts yet. ', h('a', { href: '#/prompts' }, 'Add one')));
    } catch (e) { oops(e); }
  }
  function voice() {
    if (stopMic) { stopMic(); return; }
    const before = input.value ? input.value.trimEnd() + ' ' : '';
    stopMic = listen((t) => { input.value = before + t; grow(); }, () => { stopMic = null; mic.classList.remove('rec'); mic.title = 'Voice typing'; });
    if (stopMic) { mic.classList.add('rec'); mic.title = 'Stop voice typing'; input.focus(); } else toast('This browser does not support voice typing. It works in Chrome, Edge and Safari.', 'info');
  }

  const bubble = (role, ...kids) => h('article', { class: 'msg ' + role, 'aria-label': role === 'user' ? 'You' : 'Claddy AI' }, role === 'user' ? h('span', { class: 'me' }, icon('account')) : h('img', { class: 'av', src: AV, alt: '' }), h('div', { class: 'bub' }, kids));
  const userMsg = (text, files) => bubble('user', files?.length ? h('div', { class: 'chips' }, files.map((a) => h('button', { type: 'button', class: 'chip', onclick: () => download(`/files/${a.id}/content`).catch(oops), title: `Download ${a.name}` }, /^image\/(png|jpeg|gif|webp)/.test(a.mime) ? h('img', { src: fileUrl(a.id), alt: a.name }) : icon('file'), h('span', { class: 'trunc' }, a.name), h('small', {}, bytes(a.size || 0))))) : null, text && h('p', { class: 'pre' }, text));
  const sourcesEl = (s) => s?.length ? h('details', { class: 'sources' }, h('summary', {}, `${s.length} source${s.length > 1 ? 's' : ''}`), h('ol', {}, s.map((x) => h('li', {}, h('a', { href: /^https?:/.test(x.url) ? x.url : '#', target: '_blank', rel: 'noopener noreferrer' }, x.title))))) : null;
  const filesEl = (meta) => meta.files?.length ? h('div', { class: 'changed' }, icon('check'), h('span', { class: 'grow' }, `Changed ${meta.files.map((f) => f.path).join(', ')}`), o.live && meta.undo && btn('Undo', 'undo', busy(async () => { await api('POST', `/projects/${o.projectId()}/versions/${meta.undo}/restore`); toast('Put back to how it was before this change'); o.onRestored?.(); }), 'small')) : null;
  function botMsg(text, meta = {}, last = false) {
    const acts = h('div', { class: 'acts' }, iconBtn('Copy answer', 'copy', () => copyText(text)), window.speechSynthesis && iconBtn('Read aloud', 'volume', () => { if (speechSynthesis.speaking) return speechSynthesis.cancel(); const plain = h('div', { innerHTML: md(text) }).textContent; speechSynthesis.speak(new SpeechSynthesisUtterance(plain)); }), last && iconBtn('Try again', 'retry', () => run({ retry: true })), meta.model && h('small', { class: 'soft' }, meta.model.replace('Claddy AI ', '').replace(/[()]/g, '')));
    return bubble('bot', h('strong', { class: 'who' }, meta.agent || 'Claddy AI'), text && richText(text, { preview: !o.live }), filesEl(meta), sourcesEl(meta.sources), meta.note && h('p', { class: 'mnote' }, icon('info'), meta.note), text && acts);
  }
  function welcome() {
    const ideas = o.live ? ['Build a one-page website for my business', 'Make a colourful quiz game about space', 'Create a tip calculator app', 'Design a photography portfolio'] : ['Help me write a polite email asking for a refund', 'Explain how compound interest works', 'Plan a week of easy family dinners', 'Give me ideas for a birthday party'];
    return h('div', { class: 'welcome' }, h('img', { src: AV, alt: '' }), h('h2', {}, o.live ? 'What shall we build?' : 'Hi, I\'m Claddy. What can I help with?'), h('p', { class: 'soft' }, o.live ? 'Describe your website or app. I will build it on the right while we talk.' : 'Ask a question, attach a file or picture, or start with one of these.'), needsAI(), h('div', { class: 'ideas' }, ideas.map((t) => h('button', { type: 'button', class: 'idea', onclick: () => { input.value = t; grow(); input.focus(); } }, t))));
  }
  function draw(messages) { list.replaceChildren(...(messages.length ? messages.map((m, i) => (m.role === 'user' ? userMsg(m.content, m.attachments) : botMsg(m.content, m.meta, i === messages.length - 1))) : [welcome()])); requestAnimationFrame(() => (messages.length ? down(true) : (list.scrollTop = 0))); }

  async function submit(textIn) {
    const text = (textIn ?? input.value).trim(); if (abort || (!text && !attachments.length)) return input.focus();
    stopMic?.(); const files = attachments; attachments = []; input.value = ''; grow(); drawChips();
    if (!list.querySelector('.msg')) list.replaceChildren(); list.querySelector('.acts [aria-label="Try again"]')?.remove();
    list.append(userMsg(text, files)); stuck = true; down(true);
    const ok = await run({ text, attachments: files.map((f) => f.id) });
    if (ok === 'unsent') { input.value = text; attachments = files; grow(); drawChips(); list.lastElementChild?.remove(); }
  }
  async function run(body) {
    if (body.retry) list.querySelector('.msg.bot:last-child')?.remove();
    abort = new AbortController(); const mine = abort; sendB.replaceChildren(icon('stop')); sendB.title = 'Stop'; sendB.setAttribute('aria-label', 'Stop'); let text = '', frame = 0, started = false, saved = null, steps = null;
    const answer = h('div', { class: 'md typing' }), status = h('p', { class: 'soft small' }, 'Thinking…'), live = bubble('bot', h('strong', { class: 'who' }, 'Claddy AI'), answer, status);
    list.append(live); down(true);
    const step = (path) => { if (!steps) { steps = { el: h('div', { class: 'steps' }, h('ul'), h('progress')), rows: new Map() }; live.after(steps.el); } let r = steps.rows.get(path); if (!r) { r = h('li', {}, h('span', { class: 'tick wait' }), h('span', {}, path === '*' ? 'Building preview…' : stepName(path))); steps.rows.set(path, r); steps.el.firstChild.append(r); } return r; };
    const tick = (r, ok) => r.firstChild.replaceWith(h('span', { class: 'tick ' + (ok ? 'yes' : 'no') }, icon(ok ? 'check' : 'x')));
    try {
      let projectId; try { projectId = await o.ensureProject?.(body.text); } catch (e) { oops(e); live.remove(); return 'unsent'; }
      await stream('/chat', { ...body, conversationId: conv, projectId, model: store.me.user.settings.model, webSearch: web }, {
        start: (d) => { started = true; if (d.conversationId !== conv) { conv = d.conversationId; o.onConversation?.(conv, d.title); } },
        text: (t) => { text += t; status.textContent = ''; if (!frame) frame = requestAnimationFrame(() => { frame = 0; answer.innerHTML = md(text); down(); }); },
        status: (d) => { status.textContent = d.text + '…'; down(); }, working: (d) => { status.textContent = ''; step(d.path); down(); },
        file: (d) => { tick(step(d.path), d.action !== 'failed'); down(); o.onFile?.(d); }, saved: (d) => { saved = d; },
      }, mine.signal);
      if (steps && saved?.files?.length) { tick(step('*'), true); }
    } catch (e) {
      if (!started && e.name !== 'AbortError') { oops(e); live.remove(); return 'unsent'; }
      if (e.name !== 'AbortError') { saved ||= {}; live.after(bubble('bot fail', h('p', { class: 'mnote' }, icon('alert'), e.message), h('div', { class: 'acts' }, btn('Try again', 'retry', (ev) => { ev.currentTarget.closest('.msg').remove(); run({ retry: true }); }, 'small')))); }
      else saved ||= { note: 'Stopped.' };
    } finally {
      cancelAnimationFrame(frame); abort = null; sendB.replaceChildren(icon('send')); sendB.title = 'Send'; sendB.setAttribute('aria-label', 'Send'); steps?.el.querySelector('progress')?.remove();
      for (const r of steps?.rows.values() || []) if (r.querySelector('.wait')) tick(r, false);
      refreshMe(); if (text.trim() || saved?.files?.length || saved?.note) live.replaceWith(botMsg(text.trim(), saved || {}, true)); else live.remove(); down(); o.onFinish?.(saved);
    }
    return 'sent';
  }
  return {
    el, input, submit, draw, conversationId: () => conv, busy: () => !!abort, down: () => { if (list.querySelector('.msg')) down(true); },
    fill(t) { input.value = t; grow(); input.focus(); }, attach(files) { attachments.push(...files); drawChips(); },
    destroy() { abort?.abort(); stopMic?.(); window.speechSynthesis?.cancel(); },
    async copyAll() { const t = [...list.querySelectorAll('.msg')].map((m) => `${m.getAttribute('aria-label')}:\n${(m.querySelector('.md') || m.querySelector('.pre'))?.innerText || ''}`).join('\n\n'); if (t) copyText(t); else toast('There is nothing to copy yet.', 'info'); },
    async clear() { if (!conv) { draw([]); return false; } if (abort) abort.abort(); if (!(await confirmBox('Clear this conversation?', 'Every message in this chat will be removed. Your projects and files are not affected.', 'Clear chat'))) return false; await api('POST', `/conversations/${conv}/clear`); draw([]); return true; },
    async rename(current) { const t = await askText('Rename chat', 'Chat name', current); if (!t) return null; return (await api('PATCH', `/conversations/${conv}`, { title: t })).title; },
  };
}
