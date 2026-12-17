// Light and dark theme: follows the system until the toggle is used, then remembers the choice.
import { h, icon } from './dom.js';

const root = document.documentElement;
const effective = () => root.dataset.theme || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');

export function initTheme(button) {
  const render = () => {
    const dark = effective() === 'dark';
    button.replaceChildren(icon(dark ? 'sun' : 'moon', 18), h('span', { text: dark ? 'Light theme' : 'Dark theme' }));
  };
  button.addEventListener('click', () => {
    const next = effective() === 'dark' ? 'light' : 'dark';
    root.dataset.theme = next;
    try { localStorage.setItem('seva-theme', next); } catch { /* storage blocked */ }
    render();
  });
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', render);
  render();
}
