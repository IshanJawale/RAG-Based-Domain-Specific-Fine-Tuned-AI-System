// Modals, drawers, menus, toasts. Open layers make the rest of the page inert, which also traps focus.
import { h, icon } from './dom.js';

const root = document.getElementById('overlay-root');
const appEl = document.getElementById('app');
const layers = [];
let titleSeq = 0;

function syncInert() {
  appEl.inert = layers.length > 0;
  layers.forEach((layer, i) => { layer.el.inert = i < layers.length - 1; });
}

/** Open a modal or right-hand drawer. Returns {close, body, panel}. */
export function openLayer({ title, body, footer, kind = 'modal', wide = false, onClose }) {
  const previous = document.activeElement;
  const titleId = `layer-title-${++titleSeq}`;
  const closeBtn = h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'Close' }, icon('close'));
  const panel = h('div', {
    class: `panel ${kind}${wide ? ' wide' : ''}`, role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': titleId, tabindex: '-1',
  },
  h('div', { class: 'panel-head' }, h('h2', { id: titleId, text: title }), closeBtn),
  body, footer || null);
  const el = h('div', { class: `layer ${kind === 'drawer' ? 'drawer-layer' : ''}` }, panel);
  const layer = { el, close };
  let closed = false;

  function close() {
    if (closed) return;
    closed = true;
    layers.splice(layers.indexOf(layer), 1);
    el.remove();
    syncInert();
    if (previous && document.contains(previous)) previous.focus();
    if (onClose) onClose();
  }

  closeBtn.addEventListener('click', close);
  panel.addEventListener('keydown', (e) => trapTab(e, panel));
  el.addEventListener('mousedown', (e) => { if (e.target === el) close(); });
  layers.push(layer);
  root.append(el);
  syncInert();
  const first = panel.querySelector('[data-autofocus]') || panel;
  first.focus();
  return { close, body, panel };
}

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** Keep Tab and Shift+Tab cycling inside the open dialog. */
function trapTab(e, panel) {
  if (e.key !== 'Tab') return;
  const items = [...panel.querySelectorAll(FOCUSABLE)].filter((n) => n.offsetParent !== null);
  if (!items.length) { e.preventDefault(); panel.focus(); return; }
  const first = items[0];
  const last = items[items.length - 1];
  const active = document.activeElement;
  if (e.shiftKey && (active === first || active === panel)) { e.preventDefault(); last.focus(); }
  else if (!e.shiftKey && active === last) { e.preventDefault(); first.focus(); }
}

document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape' || e.defaultPrevented || !layers.length) return;
  e.preventDefault();
  layers[layers.length - 1].close();
});

/** Yes/no question. Resolves true when confirmed. */
export function confirmDialog({ title, message, confirmLabel, danger = false }) {
  return new Promise((resolve) => {
    let answer = false;
    const ok = h('button', { type: 'button', class: `btn ${danger ? 'btn-danger' : 'btn-primary'}`, text: confirmLabel, 'data-autofocus': '' });
    const cancel = h('button', { type: 'button', class: 'btn', text: 'Cancel' });
    const layer = openLayer({
      title,
      body: h('div', { class: 'panel-body' }, h('p', { text: message })),
      footer: h('div', { class: 'panel-foot' }, cancel, ok),
      onClose: () => resolve(answer),
    });
    cancel.addEventListener('click', layer.close);
    ok.addEventListener('click', () => { answer = true; layer.close(); });
  });
}

/** Single text field. Resolves with the trimmed text, or null when cancelled. */
export function promptDialog({ title, label, value = '', confirmLabel, maxLength = 80 }) {
  return new Promise((resolve) => {
    let answer = null;
    const input = h('input', { type: 'text', id: 'prompt-input', value, maxlength: maxLength, 'data-autofocus': '' });
    const form = h('form', { id: 'prompt-form', class: 'panel-body' }, h('div', { class: 'field' }, h('label', { for: 'prompt-input', text: label }), input));
    const ok = h('button', { type: 'submit', form: 'prompt-form', class: 'btn btn-primary', text: confirmLabel });
    const cancel = h('button', { type: 'button', class: 'btn', text: 'Cancel' });
    const layer = openLayer({
      title,
      body: form,
      footer: h('div', { class: 'panel-foot' }, cancel, ok),
      onClose: () => resolve(answer),
    });
    const submit = (e) => {
      e.preventDefault();
      const text = input.value.trim();
      if (!text) { input.focus(); return; }
      answer = text;
      layer.close();
    };
    form.addEventListener('submit', submit);
    cancel.addEventListener('click', layer.close);
    input.select();
  });
}

/** Popup menu next to a button. items: [{label, note, danger, disabled, onClick}] */
export function openMenu(anchor, items) {
  document.querySelectorAll('.menu').forEach((m) => m.remove());
  const menu = h('div', { class: 'menu', role: 'menu' });
  const buttons = items.map((item) => {
    const b = h('button', { type: 'button', role: 'menuitem', class: item.danger ? 'danger' : '', disabled: item.disabled },
      h('span', { text: item.label }), item.note ? h('span', { class: 'menu-note', text: item.note }) : null);
    b.addEventListener('click', () => { close(); item.onClick?.(); });
    menu.append(b);
    return b;
  });
  document.body.append(menu);
  anchor.setAttribute('aria-expanded', 'true');

  const r = anchor.getBoundingClientRect();
  const w = menu.offsetWidth;
  menu.style.top = `${Math.min(r.bottom + 4, window.innerHeight - menu.offsetHeight - 8)}px`;
  menu.style.left = `${Math.max(8, Math.min(r.left, window.innerWidth - w - 8))}px`;

  function close(restore = true) {
    menu.remove();
    anchor.setAttribute('aria-expanded', 'false');
    document.removeEventListener('pointerdown', outside, true);
    document.removeEventListener('keydown', keys, true);
    window.removeEventListener('resize', close);
    if (restore && document.contains(anchor)) anchor.focus();
  }
  const outside = (e) => { if (!menu.contains(e.target) && e.target !== anchor) close(false); };
  const enabled = buttons.filter((b) => !b.disabled);
  const keys = (e) => {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); }
    else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const i = enabled.indexOf(document.activeElement);
      const next = e.key === 'ArrowDown' ? (i + 1) % enabled.length : (i <= 0 ? enabled.length - 1 : i - 1);
      enabled[next]?.focus();
    } else if (e.key === 'Tab') close(false);
  };
  document.addEventListener('pointerdown', outside, true);
  document.addEventListener('keydown', keys, true);
  window.addEventListener('resize', close);
  (enabled[0] || menu).focus();
  return { close };
}

let toastWrap;
export function toast(text) {
  if (!toastWrap) {
    toastWrap = h('div', { class: 'toast-wrap', role: 'status', 'aria-live': 'polite' });
    document.body.append(toastWrap);
  }
  const el = h('div', { class: 'toast', text });
  toastWrap.append(el);
  setTimeout(() => el.remove(), 3800);
}
