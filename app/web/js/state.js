// Shared app state, persisted settings and a small event bus.
import { api } from './api.js';

export const state = {
  status: null,       // /api/status
  chats: [],          // summaries for the sidebar
  active: null,       // full open chat {id, title, messages}, or null for a blank chat
  busy: false,        // an answer is being produced
};

export const bus = new EventTarget();
export const emit = (name, detail) => bus.dispatchEvent(new CustomEvent(name, { detail }));
export const on = (name, fn) => bus.addEventListener(name, (e) => fn(e.detail));

const KEY = 'seva-settings';
const DEFAULTS = {
  model: null, use_web: true, enable_agent: true, use_context: true,
  top_k_retrieval: 20, top_k_rerank: 5, show_sources: true, show_routing: true,
};
export const settings = { ...DEFAULTS };

export function loadSettings() {
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(KEY)) || {}; } catch { /* first run or blocked storage */ }
  Object.assign(settings, DEFAULTS, saved);
  const { models, default_model, web_search_available } = state.status;
  if (!models.includes(settings.model)) settings.model = default_model;
  if (!web_search_available) settings.use_web = false;
  else if (saved.use_web === undefined) settings.use_web = true;
}

export function saveSettings() {
  try { localStorage.setItem(KEY, JSON.stringify(settings)); } catch { /* storage blocked */ }
  emit('settings');
}

export const hasMessages = () => Boolean(state.active && state.active.messages.length);

export async function refreshChats() {
  state.chats = (await api.get('/api/chats')).chats;
  emit('chats');
}
