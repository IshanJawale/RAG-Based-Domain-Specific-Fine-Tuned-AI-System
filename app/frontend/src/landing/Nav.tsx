import { Menu } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { Modal } from '../components/Modal';
import { goToScene } from './scene';

interface Props {
  hasPhone: boolean;
}

/** A thin transparent bar; after the hero it collapses to a single hamburger. */
export function Nav({ hasPhone }: Props) {
  const [collapsed, setCollapsed] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const on = () => setCollapsed(window.scrollY > window.innerHeight * 0.8);
    on();
    window.addEventListener('scroll', on, { passive: true });
    return () => window.removeEventListener('scroll', on);
  }, []);

  const links: [string, string][] = [
    ['legal', 'Legal'],
    ['how', 'How it works'],
    ['local', 'On this computer'],
    ['benchmarks', 'Benchmarks'],
    ...(hasPhone ? ([['phone', 'Phone']] as [string, string][]) : []),
  ];

  return (
    <>
      <header className="lnav" data-collapsed={collapsed || undefined}>
        <Link
          to="/"
          className="wordmark"
          aria-label="SEVA AI, top of page"
          onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
        >
          SEVA<span>AI</span>
        </Link>
        <nav className="lnav__links" aria-label="Sections">
          {links.map(([id, label]) => (
            <button key={id} type="button" onClick={() => goToScene(id)}>
              {label}
            </button>
          ))}
        </nav>
        <Link to="/legal" className="lnav__open">
          Open the assistant
        </Link>
        <button
          type="button"
          className="lnav__burger"
          aria-label="Open menu"
          aria-haspopup="dialog"
          onClick={() => setOpen(true)}
        >
          <Menu size={22} aria-hidden="true" />
        </button>
      </header>
      <Modal open={open} onClose={() => setOpen(false)} title="Menu" kind="menu">
        <ul className="fullmenu">
          {links.map(([id, label]) => (
            <li key={id}>
              <button
                type="button"
                className="display"
                onClick={() => {
                  setOpen(false);
                  setTimeout(() => goToScene(id), 60);
                }}
              >
                {label}
              </button>
            </li>
          ))}
          <li>
            <Link to="/legal" className="display fullmenu__cta">
              Open the legal assistant
            </Link>
          </li>
        </ul>
      </Modal>
    </>
  );
}
