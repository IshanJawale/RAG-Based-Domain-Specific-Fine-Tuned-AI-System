import * as Menu from '@radix-ui/react-dropdown-menu';
import { ChevronsUpDown, Plus, Search, Settings, Smartphone, X } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { useUi } from '../stores/ui';
import { ChatList, useNewChat } from './ChatList';

export function Sidebar() {
  const [query, setQuery] = useState('');
  const newChat = useNewChat();
  const { navOpen, setNavOpen, openSettings, setPhoneOpen } = useUi();

  return (
    <aside id="sidebar" className="sidebar" aria-label="Menu" data-open={navOpen || undefined}>
      <div className="sidebar__top">
        <div className="sidebar__brand">
          <Link to="/" className="wordmark" aria-label="SEVA AI, home">
            SEVA<span>AI</span>
          </Link>
          <button
            type="button"
            className="icon-btn sidebar__close"
            aria-label="Close menu"
            onClick={() => setNavOpen(false)}
          >
            <X size={20} aria-hidden="true" />
          </button>
        </div>
        <Menu.Root modal={false}>
          <Menu.Trigger className="domain" aria-label="Domain: Legal. Switch domain">
            <span className="hud-label domain__label">Domain</span>
            <span className="domain__name">Legal</span>
            <ChevronsUpDown size={15} aria-hidden="true" />
          </Menu.Trigger>
          <Menu.Portal>
            <Menu.Content className="menu" align="start" sideOffset={6}>
              <Menu.Item className="menu__item" disabled>
                Legal <span className="menu__note">Open</span>
              </Menu.Item>
              {['Medicine', 'Engineering', 'Finance'].map((d) => (
                <Menu.Item key={d} className="menu__item" disabled>
                  {d} <span className="menu__note">Coming soon</span>
                </Menu.Item>
              ))}
              <Menu.Separator className="menu__sep" />
              <Menu.Item className="menu__item" asChild>
                <Link to="/">All domains</Link>
              </Menu.Item>
            </Menu.Content>
          </Menu.Portal>
        </Menu.Root>
        <button type="button" className="btn btn--glow btn--block" onClick={newChat}>
          <Plus size={18} aria-hidden="true" /> New chat
        </button>
        <div className="search">
          <Search size={15} aria-hidden="true" />
          <label htmlFor="chat-search" className="sr-only">
            Search chats
          </label>
          <input
            id="chat-search"
            type="search"
            placeholder="Search chats"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
      </div>
      <div className="sidebar__list">
        <ChatList query={query} />
      </div>
      <div className="sidebar__foot">
        <button type="button" className="side-link" onClick={() => openSettings()}>
          <Settings size={17} aria-hidden="true" /> Settings
        </button>
        <button type="button" className="side-link" onClick={() => setPhoneOpen(true)}>
          <Smartphone size={17} aria-hidden="true" /> Phone access
        </button>
      </div>
    </aside>
  );
}
