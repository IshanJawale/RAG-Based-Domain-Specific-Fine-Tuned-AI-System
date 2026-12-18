import { useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { ApiError, api } from '../api/client';
import { OkSchema } from '../api/types';
import { useUi } from '../stores/ui';

export function LoginScreen() {
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const setRequired = useUi((s) => s.setLoginRequired);
  const queryClient = useQueryClient();

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await api.post('/api/login', OkSchema, { password });
      setRequired(false);
      await queryClient.resetQueries();
    } catch (err) {
      setError(
        err instanceof ApiError && err.status === 401
          ? 'Wrong password.'
          : err instanceof Error
            ? err.message
            : 'Could not sign in.',
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="login" role="dialog" aria-modal="true" aria-label="Password required">
      <div className="login__word outline-word" aria-hidden="true">
        SEVA
      </div>
      <form className="login__form" onSubmit={(e) => void submit(e)}>
        <label htmlFor="login-password" className="hud-label">
          Password
        </label>
        <input
          id="login-password"
          type="password"
          autoComplete="current-password"
          required
          // eslint-disable-next-line jsx-a11y/no-autofocus
          autoFocus
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          aria-describedby="login-error"
        />
        <p id="login-error" className="form-error" role="alert">
          {error}
        </p>
        <button type="submit" className="btn btn--glow btn--block" disabled={busy}>
          Open SEVA
        </button>
      </form>
    </div>
  );
}
