// Rendering of answer text, retrieved authorities (margin notes) and the routing disclosure.
import { h } from './dom.js';

// ---------- Markdown ----------
const FORBID_TAGS = ['style', 'img', 'picture', 'video', 'audio', 'iframe', 'form', 'input', 'button', 'textarea', 'select', 'svg', 'math', 'link', 'meta'];
const FORBID_ATTR = ['style', 'id', 'name', 'class'];

if (window.DOMPurify) {
  window.DOMPurify.addHook('afterSanitizeAttributes', (node) => {
    if (node.tagName === 'A') {
      node.setAttribute('target', '_blank');
      node.setAttribute('rel', 'noopener noreferrer');
    }
  });
}

/** Render LLM Markdown into `el`, sanitised. Falls back to plain text if the libraries did not load. */
export function renderMarkdown(el, text) {
  if (!window.marked || !window.DOMPurify) {
    el.textContent = text;
    el.style.whiteSpace = 'pre-wrap';
    return;
  }
  const html = window.marked.parse(text || '', { gfm: true, breaks: false });
  const fragment = window.DOMPurify.sanitize(html, { FORBID_TAGS, FORBID_ATTR, RETURN_DOM_FRAGMENT: true });
  for (const table of fragment.querySelectorAll('table')) {
    const wrap = h('div', { class: 'table-wrap', tabindex: '0', role: 'region', 'aria-label': 'Table' });
    table.replaceWith(wrap);
    wrap.append(table);
  }
  el.replaceChildren(fragment);
}

// ---------- Labels (from the old Streamlit page) ----------
export const SOURCE_LABELS = { LOCAL: 'Local corpus', WEB: 'Web', BOTH: 'Corpus and web' };
export const INTENT_LABELS = {
  STATUTE: 'Bare act, statute or section',
  PRECEDENT: 'Case law and precedents',
  GENERAL_ADVICE: 'Practical legal scenario',
  CURRENT_INFORMATION: 'Needs live web information',
  GENERAL_KNOWLEDGE: 'General, non-legal query',
  UNKNOWN: 'Unclear intent',
  DRAFTING: 'Document drafting',
};

// ---------- Authorities as margin notes ----------
const isHttp = (url) => typeof url === 'string' && /^https?:\/\//i.test(url);

function kindLabel(s) {
  if (s.kind === 'web') return 'Web';
  if (s.type === 'SUPREME_COURT') return 'Supreme Court';
  if (s.type === 'HIGH_COURT') return 'High Court';
  return s.kind === 'court' ? 'Court' : 'Act';
}

function locationLine(s) {
  const section = s.section == null ? '' : String(s.section);
  if (s.kind === 'web') {
    try { return new URL(s.url || section).hostname.replace(/^www\./, ''); } catch { return ''; }
  }
  if (!section || section === 'N/A' || section === 'None') return '';
  return s.kind === 'act' ? `Section ${section}` : section;
}

function note(s, index) {
  const title = isHttp(s.url)
    ? h('a', { href: s.url, target: '_blank', rel: 'noopener noreferrer', text: s.title })
    : s.title;
  const kind = kindLabel(s);
  let where = locationLine(s);
  if (where.includes(kind)) where = ''; // "High Court of India" already says "High Court" 
  const score = Number(s.score);
  const excerptId = `excerpt-${Math.random().toString(36).slice(2, 9)}`;
  const excerpt = h('p', { class: 'note-text', id: excerptId, hidden: true, text: s.text || '' });
  const toggle = h('button', { type: 'button', class: 'note-toggle', 'aria-expanded': 'false', 'aria-controls': excerptId, text: 'Show excerpt' });
  const li = h('li', { class: 'note', 'data-kind': s.kind },
    h('span', { class: 'note-n', 'aria-hidden': 'true', text: index + 1 }),
    h('div', { class: 'note-body' },
      h('div', { class: 'note-title' }, title),
      where ? h('div', { class: 'note-line', text: where }) : null,
      h('div', { class: 'note-line', text: kind }),
      Number.isFinite(score) ? h('div', { class: 'note-score', text: `${s.scored_by === 'rerank' ? 'Rerank' : 'Distance'} score ${score.toFixed(2)}` }) : null,
      s.text ? toggle : null,
      excerpt));
  li.style.setProperty('--i', index);
  const flip = () => {
    const open = excerpt.hidden;
    excerpt.hidden = !open;
    toggle.setAttribute('aria-expanded', String(open));
    toggle.textContent = open ? 'Hide excerpt' : 'Show excerpt';
  };
  toggle.addEventListener('click', (e) => { e.stopPropagation(); flip(); });
  li.addEventListener('click', (e) => { if (!e.target.closest('a, button') && s.text) flip(); });
  return li;
}

/** The margin column: a column beside the answer on wide screens, a disclosure on narrow ones. */
export function buildMargin(sources, { reveal }) {
  const listId = `authorities-${Math.random().toString(36).slice(2, 9)}`;
  const list = h('ol', { class: 'margin-list', id: listId }, sources.map(note));
  const toggle = h('button', { type: 'button', class: 'margin-toggle', 'aria-expanded': 'false', 'aria-controls': listId, text: `Authorities (${sources.length})` });
  const aside = h('aside', { class: `margin${reveal ? ' reveal' : ''}`, 'aria-label': 'Authorities' },
    h('p', { class: 'margin-head', text: `Authorities (${sources.length})` }), toggle, list);
  toggle.addEventListener('click', () => {
    const open = aside.toggleAttribute('data-open');
    toggle.setAttribute('aria-expanded', String(open));
  });
  return aside;
}

// ---------- How this was answered ----------
const SCORE_EXPLAINER = 'Local only at 3 or above, local plus web from \u22122 to 3, web only below \u22122 (legal questions keep their closest local passages).';

export function buildHow(msg, modeLabels) {
  const r = msg.routing;
  if (!r) return null;
  const rows = [];
  const row = (term, ...desc) => rows.push(h('div', null, h('dt', { text: term }), h('dd', null, ...desc)));
  row('Router plan', SOURCE_LABELS[r.source] || r.source);
  row('Intent', INTENT_LABELS[r.intent] || r.intent);
  if (r.mode) {
    const label = modeLabels[r.mode] || r.mode;
    row('Evidence used', r.mode === 'local' ? h('span', { class: 'local-mark', text: label }) : label);
  }
  if (r.document_format) row('Document format', r.document_format.label, h('div', { class: 'basis', text: r.document_format.basis }));
  if (r.follow_up) row('Follow-up', 'Treated as a follow-up to the previous question.');
  if (r.reasoning) row('Router reasoning', r.reasoning);
  if (r.search_query) row('Searched as', r.search_query);
  if (r.decision) row('Decision', r.decision);
  if (r.top_local_score != null) row('Best local match', `${Number(r.top_local_score).toFixed(2)}. ${SCORE_EXPLAINER}`);
  return h('details', { class: 'how' }, h('summary', { text: 'How this was answered' }), h('dl', null, rows));
}

/** The one-line evidence notice under an answer, as the old page showed it. */
export function evidenceNote(msg) {
  const mode = msg.routing && msg.routing.mode;
  if (mode === 'hybrid') return 'Answer combines the legal corpus with live web sources.';
  if (mode === 'web' || (!mode && msg.used_web)) return 'Answer is based on live web sources.';
  if (mode === 'none') return 'No supporting evidence was found for this answer.';
  return null;
}
