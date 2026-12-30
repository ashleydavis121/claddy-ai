import { api, refreshMe } from '../api.js';
import { ago, askText, btn, confirmBox, debounce, download, empty, go, h, icon, iconBtn, menu, oops, toast } from '../ui.js';
export default async function () {
  const list = h('div', { class: 'list' }), q = h('input', { type: 'search', placeholder: 'Search your chats', 'aria-label': 'Search your chats', oninput: debounce(() => load().catch(oops), 250) });
  async function load() {
    const t = q.value.trim(), r = await api('GET', '/conversations' + (t ? '?q=' + encodeURIComponent(t) : ''));
    list.replaceChildren(...(r.length ? r.map((c) => { const m = iconBtn(`Options for ${c.title}`, 'more', () => menu(m, [
      ['Rename', 'edit', async () => { const n = await askText('Rename chat', 'Chat name', c.title); if (n) { try { await api('PATCH', '/conversations/' + c.id, { title: n }); await load(); } catch (e) { oops(e); } } }], ['Download', 'download', () => download(`/conversations/${c.id}/export`).catch(oops)],
      ['Delete', 'trash', async () => { if (await confirmBox('Delete this chat?', `"${c.title}" will be removed for good.`)) { try { await api('DELETE', '/conversations/' + c.id); refreshMe(); await load(); } catch (e) { oops(e); } } }, true]]));
      return h('div', { class: 'li' }, icon(c.projectId ? 'eye' : 'chat'), h('a', { class: 'grow trunc cover', href: '#/chat/' + c.id }, c.title), c.projectId && h('a', { class: 'badge', href: '#/live/' + c.projectId }, 'Live project'), h('span', { class: 'soft small' }, ago(c.updated)), m); })
      : [t ? empty('No chats match that search.') : empty('Your conversations will be kept here.', btn('Start a chat', 'plus', () => go('#/chat'), 'go'))]));
  }
  await load();
  return { title: 'Chat History', el: h('div', { class: 'wrap' }, h('div', { class: 'row' }, h('div', { class: 'grow' }, q), btn('Delete all', 'trash', async () => { if (await confirmBox('Delete every chat?', 'All of your conversations will be removed for good. Projects and files stay.', 'Delete all chats')) { try { await api('DELETE', '/conversations'); refreshMe(); await load(); toast('Chat history cleared'); } catch (e) { oops(e); } } })), list) };
}
