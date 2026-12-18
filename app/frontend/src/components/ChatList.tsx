import * as Menu from '@radix-ui/react-dropdown-menu';
import { Download, MoreHorizontal, Pencil, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { NavLink, useNavigate, useParams } from 'react-router';
import { chatUrl } from '../api/client';
import { useChats } from '../api/queries';
import type { ChatSummary } from '../api/types';
import { deleteChatWithUndo } from '../lib/chatActions';
import { useShallow } from 'zustand/react/shallow';
import { useStreams } from '../stores/streams';
import { useUi } from '../stores/ui';
import { RenameDialog } from './RenameDialog';

interface Props {
  query: string;
}

/** The per-chat menu: rename, export, delete. Shared by the sidebar rows and the HUD bar. */
export function ChatMenuItems({ chat, onRename }: { chat: ChatSummary; onRename: () => void }) {
  const navigate = useNavigate();
  const { chatId } = useParams();
  return (
    <>
      <Menu.Item className="menu__item" onSelect={onRename}>
        <Pencil size={15} aria-hidden="true" /> Rename
      </Menu.Item>
      <Menu.Item className="menu__item" asChild>
        <a href={chatUrl(chat.id, '/export')} download>
          <Download size={15} aria-hidden="true" /> Export as Markdown
        </a>
      </Menu.Item>
      <Menu.Item
        className="menu__item menu__item--danger"
        onSelect={() => deleteChatWithUndo(chat, navigate, chatId)}
      >
        <Trash2 size={15} aria-hidden="true" /> Delete chat
      </Menu.Item>
    </>
  );
}

export function ChatList({ query }: Props) {
  const chats = useChats();
  const hidden = useUi((s) => s.pendingDeletes);
  const setNavOpen = useUi((s) => s.setNavOpen);
  const streaming = useStreams(useShallow((s) => Object.keys(s.streams)));
  const [renaming, setRenaming] = useState<ChatSummary | null>(null);

  const groups = useMemo(() => {
    const q = query.trim().toLowerCase();
    const out: { group: string; items: ChatSummary[] }[] = [];
    for (const c of chats.data ?? []) {
      if (hidden.includes(c.id) || (q && !c.title.toLowerCase().includes(q))) continue;
      const last = out[out.length - 1];
      if (last && last.group === c.group) last.items.push(c);
      else out.push({ group: c.group, items: [c] });
    }
    return out;
  }, [chats.data, hidden, query]);

  if (chats.isPending) {
    return (
      <div className="chatlist chatlist--loading" aria-busy="true" aria-label="Loading chats">
        {[0, 1, 2, 3].map((i) => (
          <span key={i} className="skeleton" />
        ))}
      </div>
    );
  }
  if (chats.isError) return <p className="chatlist__empty">{chats.error.message}</p>;
  if (groups.length === 0) {
    return (
      <p className="chatlist__empty">
        {query ? 'No chats match.' : 'No chats yet. Ask a question to start one.'}
      </p>
    );
  }

  return (
    <nav className="chatlist" aria-label="Recent chats">
      {groups.map((g) => (
        <section key={g.group}>
          <h2 className="chatlist__group">{g.group}</h2>
          <ul>
            {g.items.map((c) => (
              <li key={c.id} className="chatrow">
                <NavLink
                  to={`/legal/${encodeURIComponent(c.id)}`}
                  className="chatrow__open"
                  title={c.title}
                  onClick={() => setNavOpen(false)}
                >
                  <span className="chatrow__title">{c.title}</span>
                  <span className="chatrow__sub">
                    {streaming.includes(c.id) ? (
                      <>
                        <span className="dot dot--live" /> Writing
                      </>
                    ) : (
                      c.label
                    )}
                  </span>
                </NavLink>
                <Menu.Root modal={false}>
                  <Menu.Trigger
                    className="icon-btn chatrow__more"
                    aria-label={`Options for ${c.title}`}
                  >
                    <MoreHorizontal size={18} aria-hidden="true" />
                  </Menu.Trigger>
                  <Menu.Portal>
                    <Menu.Content className="menu" align="end" sideOffset={4}>
                      <ChatMenuItems chat={c} onRename={() => setRenaming(c)} />
                    </Menu.Content>
                  </Menu.Portal>
                </Menu.Root>
              </li>
            ))}
          </ul>
        </section>
      ))}
      {renaming ? <RenameDialog chat={renaming} onClose={() => setRenaming(null)} /> : null}
    </nav>
  );
}

export function useNewChat() {
  const navigate = useNavigate();
  const setNavOpen = useUi((s) => s.setNavOpen);
  return () => {
    setNavOpen(false);
    navigate('/legal');
    requestAnimationFrame(() => document.getElementById('composer-input')?.focus());
  };
}
