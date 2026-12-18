import * as Menu from '@radix-ui/react-dropdown-menu';
import * as Tooltip from '@radix-ui/react-tooltip';
import {
  Download,
  Home,
  MenuIcon,
  MoreVertical,
  Pencil,
  Settings,
  Smartphone,
  Trash2,
} from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { chatUrl } from '../api/client';
import { useChat, useStatus } from '../api/queries';
import { deleteChatWithUndo } from '../lib/chatActions';
import { timecode } from '../lib/format';
import { useElapsed } from '../lib/hooks';
import { shortModel } from '../lib/models';
import { effectiveSettings, useSettings } from '../stores/settings';
import { NEW_KEY, useStreams } from '../stores/streams';
import { useUi } from '../stores/ui';
import { IconButton } from './IconButton';
import { RenameDialog } from './RenameDialog';

/** The 48 px readout on top of the app: READY, LIVE with a running timecode, or WARMING UP. */
export function HudBar() {
  const { chatId } = useParams();
  const navigate = useNavigate();
  const status = useStatus();
  const chat = useChat(chatId);
  const stored = useSettings();
  const { setNavOpen, openSettings, setPhoneOpen } = useUi();
  const [renaming, setRenaming] = useState(false);

  const active = useStreams((s) => s.streams[chatId ?? NEW_KEY]);
  const live = active?.status === 'running' || active?.status === 'stopping';
  const elapsed = useElapsed(active?.startedAt ?? null, live);
  const model = shortModel(effectiveSettings(stored, status.data).model);
  const warming = status.data?.state === 'loading';

  let state: 'live' | 'warm' | 'ready' = 'ready';
  if (live) state = 'live';
  else if (warming) state = 'warm';

  const chatSummary = chat.data && chatId ? { id: chat.data.id, title: chat.data.title } : null;

  return (
    <header className="hud">
      <button
        type="button"
        className="icon-btn hud__burger"
        aria-label="Open menu"
        aria-controls="sidebar"
        onClick={() => setNavOpen(true)}
      >
        <MenuIcon size={20} aria-hidden="true" />
      </button>
      <div className="hud__status" data-state={state}>
        <span
          className={`dot ${state === 'live' ? 'dot--live' : state === 'warm' ? 'dot--warm' : ''}`}
          aria-hidden="true"
        />
        {state === 'live' ? (
          <>
            <span className="hud-label hud__state">Live</span>
            <span className="hud__time tnum" aria-label={`${Math.floor(elapsed)} seconds elapsed`}>
              {timecode(elapsed)}
            </span>
          </>
        ) : state === 'warm' ? (
          <>
            <span className="hud-label hud__state">Warming up</span>
            <span className="hud__model">Loading the search index</span>
          </>
        ) : (
          <>
            <span className="hud-label hud__state">Ready</span>
            <span className="hud__model">{model}</span>
          </>
        )}
      </div>
      <Tooltip.Provider delayDuration={300}>
        <div className="hud__actions">
          {chatSummary ? (
            <>
              <Tooltip.Root>
                <Tooltip.Trigger asChild>
                  <a
                    className="icon-btn"
                    href={chatUrl(chatSummary.id, '/export')}
                    download
                    aria-label="Export chat as Markdown"
                  >
                    <Download size={19} aria-hidden="true" />
                  </a>
                </Tooltip.Trigger>
                <Tooltip.Portal>
                  <Tooltip.Content className="tooltip" sideOffset={6}>
                    Export chat as Markdown
                  </Tooltip.Content>
                </Tooltip.Portal>
              </Tooltip.Root>
              <IconButton label="Rename chat" onClick={() => setRenaming(true)}>
                <Pencil size={19} aria-hidden="true" />
              </IconButton>
              <IconButton
                label="Delete chat"
                onClick={() => deleteChatWithUndo(chatSummary, navigate, chatId)}
              >
                <Trash2 size={19} aria-hidden="true" />
              </IconButton>
            </>
          ) : null}
          <Menu.Root modal={false}>
            <Menu.Trigger className="icon-btn" aria-label="Menu">
              <MoreVertical size={19} aria-hidden="true" />
            </Menu.Trigger>
            <Menu.Portal>
              <Menu.Content className="menu" align="end" sideOffset={6}>
                <Menu.Item className="menu__item" onSelect={() => openSettings()}>
                  <Settings size={15} aria-hidden="true" /> Settings
                </Menu.Item>
                <Menu.Item className="menu__item" onSelect={() => setPhoneOpen(true)}>
                  <Smartphone size={15} aria-hidden="true" /> Phone access
                </Menu.Item>
                <Menu.Separator className="menu__sep" />
                <Menu.Item className="menu__item" asChild>
                  <Link to="/">
                    <Home size={15} aria-hidden="true" /> Back to the home page
                  </Link>
                </Menu.Item>
              </Menu.Content>
            </Menu.Portal>
          </Menu.Root>
        </div>
      </Tooltip.Provider>
      {renaming && chatSummary ? (
        <RenameDialog chat={chatSummary} onClose={() => setRenaming(false)} />
      ) : null}
    </header>
  );
}
