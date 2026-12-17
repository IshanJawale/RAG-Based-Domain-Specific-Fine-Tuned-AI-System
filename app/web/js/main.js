// Boot: load status and chats, wire the pieces together.
import { h, icon } from './dom.js';
import { api } from './api.js';
import { state, on, emit, loadSettings, refreshChats } from './state.js';
import { initAuth } from './auth.js';
import { initTheme } from './theme.js';
import { initChats, openChat } from './chats.js';
import { initChat, sendQuestion } from './chat.js';
import { openSettings } from './settings.js';
import { openPhone } from './phone.js';

const SUGGESTIONS = [
  'What is the procedure for anticipatory bail under Section 438 CrPC and its BNSS equivalent?',
  'Explain Article 21 of the Indian Constitution and the landmark cases that expanded it.',
  'What are the remedies and limitation period for a cheque dishonour under Section 138 of the NI Act?',
  'Draft a legal notice for breach of contract for an unpaid invoice of INR 15,00,000 under Section 73 of the Indian Contract Act.',
  'Draft a regular bail application for an accused arrested in an FIR for cheating under Section 318 BNS, in custody for 45 days, with the charge-sheet already filed.',
];

const $ = (id) => document.getElementById(id);

function decorate() {
  $('nav-open').append(icon('menu'));
  $('nav-close').append(icon('close'));
  $('export-chat').append(icon('download'));
  $('rename-chat').append(icon('edit'));
  $('delete-chat').append(icon('trash'));
  const withIcon = (id, name, label) => $(id).replaceChildren(icon(name, 18), h('span', { text: label }));
  withIcon('open-settings', 'sliders', 'Settings');
  withIcon('open-phone', 'phone', 'Phone access');
  $('open-settings').addEventListener('click', () => openSettings());
  $('open-phone').addEventListener('click', openPhone);
  initTheme($('toggle-theme'));
}

function renderSuggestions() {
  $('suggestions').replaceChildren(...SUGGESTIONS.map((text) => {
    const b = h('button', { type: 'button', text });
    b.addEventListener('click', () => sendQuestion(text));
    return h('li', null, b);
  }));
  on('busy', () => { $('suggestions').querySelectorAll('button').forEach((b) => { b.disabled = state.busy; }); });
}

function renderKnowledgeNote() {
  const millions = (state.status.knowledge_base.total / 1e6).toFixed(2);
  $('kb-note').textContent = `${millions} million passages from Acts and Supreme Court and High Court judgments`;
}

function renderNotice() {
  const bar = $('notice-bar');
  const { state: s, error } = state.status;
  if (s === 'loading') {
    bar.replaceChildren(h('p', { class: 'notice', text: 'Loading the search index. This can take a minute after a restart. You can type your question meanwhile.' }));
  } else if (s === 'error') {
    bar.replaceChildren(h('p', { class: 'notice error', text: `The search index did not load: ${error}. Restart the app after fixing it.` }));
  } else {
    bar.replaceChildren();
  }
}

async function pollUntilReady() {
  while (state.status.state === 'loading') {
    await new Promise((r) => setTimeout(r, 2000));
    try {
      state.status = { ...state.status, ...(await api.get('/api/status')) };
    } catch { /* keep trying */ }
    renderNotice();
    emit('status');
  }
}

async function boot() {
  initAuth();
  decorate();
  try {
    state.status = await api.get('/api/status');
  } catch (e) {
    if (e.status !== 401) $('notice-bar').replaceChildren(h('p', { class: 'notice error', text: e.message }));
    return;
  }
  if (state.status.fake) document.title = 'SEVA AI (demo)';
  const wantedChat = new URLSearchParams(location.search).get('chat'); // read before the header rewrites the URL
  loadSettings();
  renderSuggestions();
  renderKnowledgeNote();
  renderNotice();
  initChats();
  initChat();
  try {
    await refreshChats();
    if (wantedChat) await openChat(wantedChat);
  } catch { /* the sidebar shows an empty list */ }
  if (state.status.state === 'loading') pollUntilReady();
}

boot();
