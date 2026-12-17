// Settings drawer: model, answering options and knowledge-base facts. Saved in this browser.
import { h } from './dom.js';
import { state, settings, saveSettings } from './state.js';
import { openLayer, toast } from './ui.js';

const fmt = (n) => Number(n).toLocaleString('en-IN');

const TOGGLES = [
  ['use_web', 'Web search', 'Add live web results when the legal corpus is weak, and let the agent search the web. Off keeps every answer on the local corpus, and nothing leaves this computer for search.'],
  ['enable_agent', 'Agent tool calling', 'Lets the assistant draft Word documents, calculate Section 34 CPC interest and damages, and look up bare acts and precedents.'],
  ['use_context', 'Use chat context', 'Resolves follow-ups such as \u201Cand the punishment?\u201D using earlier messages in this chat.'],
  ['show_sources', 'Show retrieved citations', 'Lists the authorities behind each answer beside it.'],
  ['show_routing', 'Show routing reasoning', 'Adds \u201CHow this was answered\u201D under each answer.'],
];

function switchRow({ key, name, help, disabled }) {
  const id = `set-${key}`;
  const box = h('input', { type: 'checkbox', class: 'switch', role: 'switch', id, checked: disabled ? false : settings[key], disabled });
  box.addEventListener('change', () => { settings[key] = box.checked; saveSettings(); });
  return h('div', { class: 'setting' }, h('label', { class: 'name', for: id, text: name }), box, h('span', { class: 'help', text: help }));
}

function rangeRow({ key, name, help, min, max, step }) {
  const id = `set-${key}`;
  const out = h('output', { for: id, text: settings[key] });
  const input = h('input', { type: 'range', id, min, max, step, value: settings[key], 'aria-describedby': `${id}-help` });
  input.addEventListener('input', () => { out.textContent = input.value; });
  input.addEventListener('change', () => { settings[key] = Number(input.value); saveSettings(); });
  return h('div', { class: 'setting range' }, h('label', { class: 'name', for: id, text: name }), out, h('span', { class: 'help', id: `${id}-help`, text: help }), input);
}

function modelNotes() {
  const { hpc, hpc_model: hpcModel, hpc_tunnel_command: command } = state.status;
  const box = h('div');
  if (hpc) {
    box.append(h('dl', { class: 'kv' },
      h('dt', { text: 'HPC server' }), h('dd', { text: `Online (${hpc.host || 'cn02'})` }),
      h('dt', { text: 'GPU' }), h('dd', { text: hpc.device || 'RTX PRO 6000' }),
      h('dt', { text: 'Model' }), h('dd', { text: hpc.active_model || 'Qwen3-VL-Legal' }),
      h('dt', { text: 'VRAM' }), h('dd', { text: `${hpc.vram_allocated_gb ?? 0} GB` })));
  }
  if (!hpc && settings.model === hpcModel) {
    const copy = h('button', { type: 'button', class: 'btn', text: 'Copy command' });
    copy.addEventListener('click', async () => {
      try { await navigator.clipboard.writeText(command); toast('Command copied'); } catch { toast('Select the command and copy it'); }
    });
    box.append(h('div', { class: 'warn' },
      h('p', { text: 'The HPC tunnel is not connected. Run this on your laptop, then pick the model again:' }),
      h('code', { text: command }), copy));
  }
  return box;
}

export function openSettings(focus) {
  const { models, knowledge_base: kb, web_search_available: webOk } = state.status;

  const select = h('select', { id: 'set-model', 'aria-describedby': 'set-model-help' },
    models.map((m) => h('option', { value: m, selected: m === settings.model, text: m })));
  let notes = modelNotes();
  select.addEventListener('change', () => {
    settings.model = select.value;
    saveSettings();
    const fresh = modelNotes();
    notes.replaceWith(fresh);
    notes = fresh;
  });
  if (focus === 'model') select.setAttribute('data-autofocus', '');

  const body = h('div', { class: 'panel-body' },
    h('div', { class: 'field' },
      h('label', { for: 'set-model', text: 'Model' }), select,
      h('span', { class: 'help', id: 'set-model-help', text: 'Fine-tuned and base models run on this computer. The HPC model runs on the Plaksha cluster through an SSH tunnel. Gemini needs an API key and uses the internet.' }),
      notes),
    h('section', { class: 'drawer-section' }, h('h3', { text: 'Answers' }),
      TOGGLES.map(([key, name, help]) => switchRow({
        key, name, help: key === 'use_web' && !webOk ? 'Unavailable. Set TAVILY_API_KEY in .env to turn on web search.' : help,
        disabled: key === 'use_web' && !webOk,
      })),
      rangeRow({ key: 'top_k_retrieval', name: 'Retrieval candidates', help: 'Passages fetched before reranking. More is slower and can find more.', min: 10, max: 50, step: 5 }),
      rangeRow({ key: 'top_k_rerank', name: 'Reranked passages', help: 'Passages the answer is written from.', min: 3, max: 10, step: 1 })),
    h('section', { class: 'drawer-section' }, h('h3', { text: 'Legal knowledge base' }),
      h('dl', { class: 'kv' },
        h('dt', { text: 'Indexed passages' }), h('dd', { text: fmt(kb.total) }),
        h('dt', { text: 'High Court judgments' }), h('dd', { text: fmt(kb.high_court) }),
        h('dt', { text: 'Supreme Court judgments' }), h('dd', { text: fmt(kb.supreme_court) }),
        h('dt', { text: 'Central and State Acts' }), h('dd', { text: fmt(kb.acts) }),
        h('dt', { text: 'Search engine' }), h('dd', { text: kb.engine }))),
    state.status.fake ? h('p', { class: 'help', text: 'Demo mode: answers are sample text and no model is running.' }) : null);
  openLayer({ title: 'Settings', body, kind: 'drawer' });
}
