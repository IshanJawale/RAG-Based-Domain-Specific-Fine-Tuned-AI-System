// Password screen, shown only when the server answers 401.
import { api, setAuthHandler } from './api.js';

export function initAuth() {
  const screen = document.getElementById('login');
  const form = document.getElementById('login-form');
  const input = document.getElementById('login-password');
  const error = document.getElementById('login-error');

  setAuthHandler(() => {
    if (!screen.hidden) return;
    screen.hidden = false;
    document.getElementById('app').inert = true;
    input.focus();
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    error.textContent = '';
    try {
      await api.post('/api/login', { password: input.value });
      location.reload();
    } catch (err) {
      error.textContent = err.status === 401 ? 'Wrong password.' : err.message;
      input.select();
    }
  });
}
