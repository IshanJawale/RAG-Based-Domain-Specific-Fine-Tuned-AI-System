// The thread (questions, streamed answers, margin notes) and the composer.
import { h, clear, icon } from './dom.js';
import { ask } from './api.js';
import { state, settings, emit, on, hasMessages, refreshChats } from './state.js';
import { renderMarkdown, buildMargin, buildHow, evidenceNote } from './render.js';
import { documentBlock } from './documents.js';
import { openSettings } from './settings.js';

const main = document.getElementById('main');
const thread = document.getElementById('thread');
const messagesEl = document.getElementById('messages');
const input = document.getElementById('composer-input');
const sendBtn = document.getElementById('send');
const form = document.getElementById('composer');
const chip = document.getElementById('model-chip');

let stick = true; // follow the answer unless the reader scrolled up

const nearBottom = () => thread.scrollHeight - thread.scrollTop - thread.clientHeight < 80;
const scrollToEnd = () => { thread.scrollTop = thread.scrollHeight; };
const followIfSticky = () => { if (stick) scrollToEnd(); };

// ---------- mode, composer ----------
export function updateMode() {
  main.dataset.mode = hasMessages() ? 'chat' : 'empty';
}

function updateSend() {
  const ready = state.status && state.status.state === 'ready';
  sendBtn.disabled = !(input.value.trim() && !state.busy && ready);
}

function autosize() {
  input.style.height = 'auto';
  input.style.height = `${Math.min(input.scrollHeight, 176)}px`;
}

function renderChip() {
  chip.textContent = settings.model || '';
  chip.title = `Model: ${settings.model}. Change it in Settings.`;
}

export function focusComposer() { input.focus(); }

export function initChat() {
  sendBtn.append(icon('send', 20));
  thread.addEventListener('scroll', () => { stick = nearBottom(); }, { passive: true });
  input.addEventListener('input', () => { autosize(); updateSend(); });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
      e.preventDefault();
      form.requestSubmit();
    }
  });
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    sendQuestion(input.value);
  });
  chip.addEventListener('click', () => openSettings('model'));
  on('active', renderActive);
  on('busy', updateSend);
  on('status', updateSend);
  on('settings', () => { renderChip(); if (!state.busy) renderActive({ keepScroll: true }); });
  renderChip();
  renderActive();
}

// ---------- stored messages ----------
export function renderActive(opts) {
  const keepScroll = Boolean(opts && opts.keepScroll);
  const top = thread.scrollTop;
  clear(messagesEl);
  const messages = state.active ? state.active.messages : [];
  messages.forEach((msg, idx) => messagesEl.append(msg.role === 'user' ? userBlock(msg) : storedAnswer(msg, idx)));
  updateMode();
  if (keepScroll) thread.scrollTop = top;
  else { stick = true; scrollToEnd(); }
}

function userBlock(msg) {
  return h('div', { class: 'you' }, h('span', { class: 'you-label', text: 'You' }), h('p', { class: 'you-text', text: msg.content }));
}

function storedAnswer(msg, idx) {
  const parts = createAnswer();
  fillAnswer(parts, msg, idx, state.active, { reveal: false });
  return parts.root;
}

// ---------- one answer ----------
function createAnswer() {
  const progressSlot = h('div');
  const prose = h('div', { class: 'prose', 'aria-live': 'polite' });
  const after = h('div', { class: 'after' });
  const root = h('article', { class: `answer${settings.show_sources ? ' has-margin' : ''}` }, progressSlot, prose, after);
  return { root, progressSlot, prose, after };
}

function renderAfter(parts, msg, idx, chat) {
  const { after } = parts;
  clear(after);
  if (msg.error) after.append(h('div', { class: 'alert', role: 'alert', text: msg.error }));
  const note = !msg.error && evidenceNote(msg);
  if (note) after.append(h('p', { class: 'evidence-note', text: note }));
  if (msg.tool_used) after.append(h('p', { class: 'evidence-note', text: `Tool used: ${msg.tool_used}` }));
  if (settings.show_routing) {
    const how = buildHow(msg, state.status.mode_labels || {});
    if (how) after.append(how);
  }
  if (msg.document && chat) {
    after.append(documentBlock(chat.id, idx, msg, (updated) => {
      chat.messages[idx] = updated;
      renderAfter(parts, updated, idx, chat);
    }));
  }
  if (msg.model) after.append(h('p', { class: 'model-name', text: msg.model }));
}

/** Final state of an answer. `streamed` is the text already on screen (skips a needless re-render). */
function fillAnswer(parts, msg, idx, chat, { reveal, streamed = null }) {
  const { root, prose } = parts;
  prose.classList.remove('streaming');
  prose.removeAttribute('aria-busy');
  if (msg.error) prose.replaceChildren();
  else if (streamed !== msg.content) renderMarkdown(prose, msg.content || '');
  renderAfter(parts, msg, idx, chat);
  root.querySelector(':scope > .margin')?.remove();
  const sources = settings.show_sources ? msg.sources || [] : [];
  root.classList.toggle('has-margin', sources.length > 0);
  if (sources.length) root.append(buildMargin(sources, { reveal }));
}

// ---------- progress while the pipeline works ----------
function createProgress() {
  const list = h('ul', { class: 'steps' });
  const el = h('div', { class: 'progress' }, list);
  let current = null;
  const settle = (li) => {
    li.classList.remove('current');
    li.querySelector('.mark').replaceChildren(icon('check', 14));
  };
  return {
    el,
    add(label) {
      if (current) settle(current);
      current = h('li', { class: 'current' }, h('span', { class: 'mark' }, h('span', { class: 'dot' })), h('span', { text: label }));
      list.append(current);
    },
    /** Swap the live list for a collapsed "Researched in N s". */
    finish(seconds) {
      if (current) settle(current);
      const summary = h('summary', { text: `Researched in ${seconds.toFixed(1)} s` });
      return h('details', { class: 'researched' }, summary, list);
    },
  };
}

// ---------- asking ----------
export async function sendQuestion(raw) {
  const text = raw.trim();
  if (!text || state.busy || !state.status || state.status.state !== 'ready') return;
  state.busy = true;
  emit('busy');

  const userMsg = { role: 'user', content: text, ts: Date.now() / 1000 };
  let chat = state.active;
  if (chat) chat.messages.push(userMsg);
  if (!hasMessages()) clear(messagesEl);
  main.dataset.mode = 'chat';
  messagesEl.append(userBlock(userMsg));

  const parts = createAnswer();
  const progress = createProgress();
  parts.progressSlot.append(progress.el);
  messagesEl.append(parts.root);
  stick = true;
  scrollToEnd();
  input.value = '';
  autosize();

  const started = performance.now();
  let streamed = '';
  let began = false;
  let final = null;
  let failure = null;
  let frame = 0;

  const paint = () => { frame = 0; renderMarkdown(parts.prose, streamed); followIfSticky(); };
  const begin = () => {
    if (began) return;
    began = true;
    parts.progressSlot.replaceChildren(progress.finish((performance.now() - started) / 1000));
    parts.prose.classList.add('streaming');
    parts.prose.setAttribute('aria-busy', 'true');
  };

  const body = {
    chat_id: chat ? chat.id : null,
    question: text,
    settings: {
      model: settings.model, use_web: settings.use_web, enable_agent: settings.enable_agent, use_context: settings.use_context,
      top_k_retrieval: settings.top_k_retrieval, top_k_rerank: settings.top_k_rerank,
    },
  };

  try {
    await ask(body, (ev) => {
      if (ev.type === 'chat') {
        chat = { id: ev.chat.id, title: ev.chat.title, messages: [userMsg] };
        if (parts.root.isConnected) { state.active = chat; emit('meta'); }
        refreshChats();
      } else if (ev.type === 'step' || ev.type === 'phase') {
        progress.add(ev.label);
        followIfSticky();
      } else if (ev.type === 'token') {
        begin();
        streamed += ev.text;
        if (!frame) frame = requestAnimationFrame(paint);
      } else if (ev.type === 'replace') {
        begin();
        streamed = ev.text;
        paint();
      } else if (ev.type === 'error') {
        failure = ev.message;
      } else if (ev.type === 'done') {
        final = ev.message;
      }
    });
  } catch (e) {
    failure = e.message;
  }

  if (frame) cancelAnimationFrame(frame);
  if (final && chat) {
    const idx = chat.messages.push(final) - 1;
    if (!began) parts.progressSlot.replaceChildren(...(final.error ? [] : [progress.finish((performance.now() - started) / 1000)]));
    fillAnswer(parts, final, idx, chat, { reveal: true, streamed: began ? streamed : null });
  } else {
    // The request failed before a stored answer came back: show why, and give the question back
    parts.prose.classList.remove('streaming');
    parts.prose.removeAttribute('aria-busy');
    parts.progressSlot.replaceChildren();
    parts.after.replaceChildren(h('div', { class: 'alert', role: 'alert', text: failure || 'Something went wrong. Try again.' }));
    if (!chat) input.value = text;
    autosize();
  }
  if (state.active === chat) emit('meta');
  state.busy = false;
  emit('busy');
  followIfSticky();
  refreshChats();
}
