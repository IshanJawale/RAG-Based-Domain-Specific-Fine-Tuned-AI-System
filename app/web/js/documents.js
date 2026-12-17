// The document block under an answer, plus the preview and fill-in dialogs.
import { h, clear, icon, plural } from './dom.js';
import { api } from './api.js';
import { openLayer, toast } from './ui.js';

const url = (chatId, idx, tail = '') => `/api/chats/${encodeURIComponent(chatId)}/messages/${idx}/document${tail}`;

/** msg.document = {type, filename, blanks, known_format}. `onUpdated(newMessage)` re-renders the block. */
export function documentBlock(chatId, idx, msg, onUpdated) {
  const doc = msg.document;
  const sheet = h('span', { class: 'sheet-icon', 'aria-hidden': 'true' }, [1, 2, 3, 4, 5].map(() => h('i')));
  const actions = h('div', { class: 'doc-actions' },
    h('a', { class: 'btn btn-primary', href: url(chatId, idx), download: doc.filename }, icon('download', 18), 'Download .docx'),
    h('button', { type: 'button', class: 'btn', text: 'Preview', onclick: () => openPreview(chatId, idx, doc) }));
  if (doc.known_format && doc.blanks > 0) {
    actions.append(h('button', { type: 'button', class: 'btn', text: 'Fill in details', onclick: () => openFill(chatId, idx, doc, onUpdated) }));
  }
  const status = doc.known_format
    ? (doc.blanks > 0
      ? h('span', { class: 'badge todo', text: `${plural(doc.blanks, 'detail', 'details')} to fill` })
      : h('span', { class: 'badge done', text: 'All details filled' }))
    : null;
  return h('div', { class: 'doc' }, sheet,
    h('div', { class: 'doc-info' }, h('div', { class: 'doc-type', text: doc.type }), status, actions));
}

/** Text with each blank marker highlighted. */
function withBlanks(text, marker) {
  const parts = text.split(marker);
  const out = [];
  parts.forEach((part, i) => {
    if (i) out.push(h('mark', { class: 'blank', text: marker }));
    if (part) out.push(part);
  });
  return out;
}

async function openPreview(chatId, idx, doc) {
  const body = h('div', { class: 'panel-body' }, h('p', { text: 'Loading the preview' }));
  const layer = openLayer({ title: doc.type, body, kind: 'modal', wide: true });
  try {
    const data = await api.get(url(chatId, idx, '/preview'));
    const paper = h('div', { class: 'paper', tabindex: '0', role: 'region', 'aria-label': 'Document preview' },
      data.body.map((p) => h('p', { class: p.bold ? 'bold' : '' }, withBlanks(p.text, data.blank_marker))));
    clear(body).append(paper);
    if (data.truncated) body.append(h('p', { class: 'kv', text: 'The preview shows the first 150 paragraphs. The download has the whole document.' }));
    if (data.checklist.length) {
      body.append(h('div', { class: 'checklist' }, h('h3', { text: 'Drafter\u2019s checklist' }),
        h('ul', null, data.checklist.map((item) => h('li', { text: item })))));
    }
  } catch (e) {
    clear(body).append(h('p', { class: 'form-error', text: e.message }));
  }
  return layer;
}

async function openFill(chatId, idx, doc, onUpdated) {
  const body = h('div', { class: 'panel-body' }, h('p', { text: 'Loading the form' }));
  const submit = h('button', { type: 'submit', form: 'fill-form', class: 'btn btn-primary', text: 'Update document', disabled: true });
  const cancel = h('button', { type: 'button', class: 'btn', text: 'Cancel' });
  const error = h('p', { class: 'form-error', role: 'alert' });
  const form = h('form', { id: 'fill-form' }, body);
  const layer = openLayer({ title: 'Fill in details', body: form, kind: 'modal', footer: h('div', { class: 'panel-foot' }, cancel, submit) });
  cancel.addEventListener('click', layer.close);
  let blanks = [];
  const inputs = {};

  async function send(e) {
    e.preventDefault();
    const values = {};
    for (const b of blanks) values[b.name] = inputs[b.name].value;
    submit.disabled = true;
    error.textContent = '';
    try {
      const res = await api.post(url(chatId, idx, '/fill'), { values });
      layer.close();
      toast(`Updated ${plural(res.updated, 'field', 'fields')}`);
      onUpdated(res.message);
    } catch (err) {
      error.textContent = err.message;
      submit.disabled = false;
    }
  }
  form.addEventListener('submit', send);

  try {
    const data = await api.get(url(chatId, idx, '/preview'));
    blanks = data.blanks;
    clear(body);
    body.append(h('p', { class: 'field help', text: `${doc.type}. Leave a field empty to keep it blank.` }));
    blanks.forEach((b, i) => {
      const id = `fill-${b.name}`;
      inputs[b.name] = b.is_list
        ? h('textarea', { id, rows: 3 })
        : h('input', { id, type: 'text', autocomplete: 'off' });
      if (i === 0) inputs[b.name].setAttribute('data-autofocus', '');
      body.append(h('div', { class: 'field' },
        h('label', { for: id, text: b.label }),
        inputs[b.name],
        h('span', { class: 'help', text: b.is_list ? `${b.description}. One item per line.` : b.description })));
    });
    body.append(error);
    submit.disabled = false;
    (inputs[blanks[0]?.name] || layer.panel).focus();
  } catch (err) {
    clear(body).append(h('p', { class: 'form-error', text: err.message }));
  }
}
