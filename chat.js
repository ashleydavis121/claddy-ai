import { nav } from '../nav.js';
import { api, refreshMe, store } from '../api.js';
import { btn, busy, confirmBox, download, go, h, iconBtn, icon, menu, oops, toast } from '../ui.js';
import { chatPanel } from '../chatpanel.js';

export default async function ({ id }) {
  let conv = id ? await api('GET', '/conversations/' + id) : null; const pending = store.pending; store.pending = null;
  const title = h('h2', { class: 'grow trunc' }, conv?.title || 'New chat');
  const p = chatPanel({ conversationId: conv?.id, onConversation: (cid, t) => { conv = { id: cid, title: t }; title.textContent = t; nav.replace(`#/chat/${cid}`); } });
  p.draw(conv?.messages || []);
  // Live Preview is always the customer's choice. The conversation moves with them.
  const openLive = busy(async () => {
    if (p.busy()) return toast('Please wait for the answer to finish first.', 'info');
    const cid = p.conversationId(); if (!cid) { store.pending = p.input.value ? { text: p.input.value } : null; return go('#/live'); }
    if (conv.projectId) return go(`#/live/${conv.projectId}`);
    const pr = await api('POST', '/projects', { name: conv.title }); await api('PATCH', `/conversations/${cid}`, { projectId: pr.id }); refreshMe(); go(`#/live/${pr.id}`);
  });
  const more = iconBtn('Chat options', 'more', () => menu(more, [
    ['Copy conversation', 'copy', () => p.copyAll()],
    p.conversationId() && ['Download conversation', 'download', () => download(`/conversations/${p.conversationId()}/export`).catch(oops)],
    p.conversationId() && ['Rename', 'edit', async () => { try { const t = await p.rename(title.textContent); if (t) { title.textContent = t; conv.title = t; } } catch (e) { oops(e); } }],
    ['Clear conversation', 'undo', () => p.clear().then((x) => x && toast('Conversation cleared'), oops)],
    p.conversationId() && ['Delete chat', 'trash', async () => { if (await confirmBox('Delete this chat?', 'It will be removed from your chat history for good.')) { try { await api('DELETE', '/conversations/' + p.conversationId()); refreshMe(); go('#/history'); toast('Chat deleted'); } catch (e) { oops(e); } } }, true],
  ]));
  return {
    title: 'Chat with Claddy AI', cls: 'fill', destroy: p.destroy,
    el: h('section', { class: 'panel chatwrap' }, h('div', { class: 'phead' }, icon('chat', 'pic'), title, btn('Live Preview', 'eye', openLive, 'small livebtn'), btn('New chat', 'plus', () => { nav.go('#/chat?new=' + Date.now()); }, 'small'), more), p.el),
    ready() { p.down(); if (pending) { if (pending.files) p.attach(pending.files); if (pending.send) p.submit(pending.text); else p.fill(pending.text || ''); } else if (matchMedia('(min-width:1101px)').matches) p.input.focus(); },
  };
}
