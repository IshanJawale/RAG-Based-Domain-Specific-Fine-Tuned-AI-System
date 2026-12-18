import * as Tooltip from '@radix-ui/react-tooltip';
import { useEffect } from 'react';
import '../styles/app.css';
import { Outlet, useNavigate } from 'react-router';
import { setUnauthorizedHandler } from '../api/client';
import { useStatus } from '../api/queries';
import { HudBar } from '../components/HudBar';
import { LoginScreen } from '../components/LoginScreen';
import { PhonePanel } from '../components/PhonePanel';
import { SettingsDrawer } from '../components/SettingsDrawer';
import { Sidebar } from '../components/Sidebar';
import { Toasts } from '../components/Toasts';
import { stopAsk } from '../lib/ask';
import { useStreams } from '../stores/streams';
import { useUi } from '../stores/ui';

/** Everything under /legal: sidebar, HUD bar, drawers, login and toasts around the routed chat. */
export default function AppShell() {
  const navigate = useNavigate();
  const loginRequired = useUi((s) => s.loginRequired);
  const navOpen = useUi((s) => s.navOpen);
  const setNavOpen = useUi((s) => s.setNavOpen);
  const status = useStatus();

  useEffect(() => {
    setUnauthorizedHandler(() => useUi.getState().setLoginRequired(true));
    return () => setUnauthorizedHandler(() => {});
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        navigate('/legal');
        requestAnimationFrame(() => document.getElementById('composer-input')?.focus());
      } else if (e.key === 'Escape') {
        if (document.querySelector('dialog[open]')) return;
        if (useUi.getState().navOpen) return setNavOpen(false);
        for (const [key, s] of Object.entries(useStreams.getState().streams)) {
          if (s.status === 'running') stopAsk(key);
        }
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [navigate, setNavOpen]);

  const needsLogin =
    loginRequired || (status.error && 'status' in status.error && status.error.status === 401);

  return (
    <Tooltip.Provider delayDuration={300}>
      <div className="app" data-nav={navOpen ? 'open' : 'closed'} inert={Boolean(needsLogin)}>
        <a className="skip" href="#composer-input">
          Skip to the question box
        </a>
        <Sidebar />
        <button
          type="button"
          className="app__scrim"
          aria-label="Close menu"
          tabIndex={-1}
          onClick={() => setNavOpen(false)}
        />
        <div className="app__main">
          <HudBar />
          <Outlet />
        </div>
        <SettingsDrawer />
        <PhonePanel />
      </div>
      {needsLogin ? <LoginScreen /> : null}
      <Toasts />
    </Tooltip.Provider>
  );
}
