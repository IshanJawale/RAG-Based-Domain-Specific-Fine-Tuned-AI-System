// Sidebar (domain, new chat, recent chats), the chat header actions and the phone-width menu drawer.
import { h, clear, icon } from './dom.js';
import { api } from './api.js';
import { state, emit, on, refreshChats } from './state.js';
import { confirmDialog, promptDialog, openMenu, toast } from './ui.js';
import { focusComposer } from './chat.js';

const app = document.getElementById('app');
const listEl = document.getElementById('chat-list');
const titleEl = document.getElementById('chat-title');
const actionsEl = document.getElementById('chat-actions');
const exportEl = document.getElementById('export-chat');

// ---------- opening, creating, renaming, deleting ----------
export async function openChat(id) {
  try {
    state.active = await api.get(`/api/chats/${encodeURIComponent(id)}`);
    emit('active');
    emit('meta');
    closeNav();
  } catch (e) {
    toast(e.message);
    if (e.status === 404) refreshChats();
  }
}

export function newChat() {
  state.active = null;
  emit('active');
  emit('meta');
  closeNav();
  focusComposer();
}

async function renameChat(chat) {
  const title = await promptDialog({ title: 'Rename chat', label: 'Title', value: chat.title, confirmLabel: 'Save' });
  if (!title || title === chat.title) return;
  try {
    await api.patch(`/api/chats/${encodeURIComponent(chat.id)}`, { title });
    if (state.active && state.active.id === chat.id) state.active.title = title;
    await refreshChats();
    emit('meta');
  } catch (e) { toast(e.message); }
}

async function deleteChat(chat) {
  const ok = await confirmDialog({
    title: 'Delete this chat?',
    message: `\u201C${chat.title}\u201D and its messages will be removed. Generated documents stay in generated_documents/.`,
    confirmLabel: 'Delete chat', danger: true,
  });
  if (!ok) return;
  try {
    await api.del(`/api/chats/${encodeURIComponent(chat.id)}`);
    if (state.active && state.active.id === chat.id) { state.active = null; emit('active'); }
    await refreshChats();
    emit('meta');
  } catch (e) { toast(e.message); }
}

async function clearAll() {
  const ok = await confirmDialog({
    title: 'Clear all chats?',
    message: 'Every saved legal chat will be removed. Generated documents stay in generated_documents/.',
    confirmLabel: 'Delete all chats', danger: true,
  });
  if (!ok) return;
  try {
    await api.del('/api/chats');
    state.active = null;
    emit('active');
    await refreshChats();
    emit('meta');
  } catch (e) { toast(e.message); }
}

// ---------- rendering ----------
function renderList() {
  clear(listEl);
  if (!state.chats.length) {
    listEl.append(h('p', { class: 'chat-empty', text: 'No chats yet. Ask a question to start one.' }));
    return;
  }
  let group = null;
  let ul = null;
  for (const chat of state.chats) {
    if (chat.group !== group) {
      group = chat.group;
      listEl.append(h('h2', { class: 'chat-group', text: group }));
      ul = h('ul');
      listEl.append(ul);
    }
    const active = state.active && state.active.id === chat.id;
    const more = h('button', { type: 'button', class: 'icon-btn', 'aria-label': `Options for ${chat.title}`, 'aria-haspopup': 'menu', 'aria-expanded': 'false' }, icon('more'));
    more.addEventListener('click', () => openMenu(more, [
      { label: 'Rename', onClick: () => renameChat(chat) },
      { label: 'Delete chat', danger: true, onClick: () => deleteChat(chat) },
    ]));
    const open = h('button', { type: 'button', class: 'chat-open', 'aria-current': active ? 'page' : null },
      h('span', { class: 't', text: chat.title }), h('span', { class: 's', text: chat.label }));
    open.addEventListener('click', () => openChat(chat.id));
    ul.append(h('li', { class: `chat-item${active ? ' active' : ''}` }, open, more));
  }
  listEl.append(h('button', { type: 'button', class: 'side-link', text: 'Clear all chats', onclick: clearAll }));
}

function renderHeader() {
  const chat = state.active;
  titleEl.textContent = chat ? chat.title : '';
  actionsEl.hidden = !chat;
  if (chat) exportEl.href = `/api/chats/${encodeURIComponent(chat.id)}/export`;
  try {
    history.replaceState(null, '', chat ? `?chat=${encodeURIComponent(chat.id)}` : location.pathname);
  } catch { /* not critical */ }
}

// ---------- phone-width menu ----------
export function openNav() {
  app.dataset.nav = 'open';
  document.getElementById('new-chat').focus();
}
export function closeNav() {
  if (app.dataset.nav !== 'open') return;
  app.dataset.nav = 'closed';
  document.getElementById('nav-open').focus({ preventScroll: true });
}

export function initChats() {
  document.getElementById('new-chat').addEventListener('click', newChat);
  document.getElementById('nav-open').addEventListener('click', openNav);
  document.getElementById('nav-close').addEventListener('click', closeNav);
  document.getElementById('nav-scrim').addEventListener('click', closeNav);
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && app.dataset.nav === 'open' && !document.querySelector('.layer, .menu')) closeNav();
  });

  const domain = document.getElementById('domain-btn');
  domain.addEventListener('click', () => openMenu(domain, [
    { label: 'Legal', note: 'Open', onClick: () => {} },
    { label: 'Medicine', note: 'Coming soon', disabled: true },
    { label: 'Engineering', note: 'Coming soon', disabled: true },
    { label: 'Finance', note: 'Coming soon', disabled: true },
  ]));

  document.getElementById('rename-chat').addEventListener('click', () => state.active && renameChat(state.active));
  document.getElementById('delete-chat').addEventListener('click', () => state.active && deleteChat(state.active));

  on('chats', renderList);
  on('meta', () => { renderList(); renderHeader(); });
  on('active', () => { renderList(); renderHeader(); });
  renderList();
  renderHeader();
}
