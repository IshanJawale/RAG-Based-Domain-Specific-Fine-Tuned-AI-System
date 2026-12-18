import { Menu } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { Modal } from '../components/Modal';
import { goToScene } from './scene';

interface Props {
  hasPhone: boolean;
}

/**
 * Always a compact, visible bar: wordmark, the section links, a progress line and the assistant link.
 * (The reference site collapses to a lone hamburger, which hides every section; this one does not on
 * desktop. On a phone the links move into the menu but the progress line and the assistant link stay.)
 */
export function Nav({ hasPhone }: Props) {
  const [solid, setSolid] = useState(false);
  const [active, setActive] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const progress = useRef<HTMLElement>(null);

  const links: [string, string][] = [
    ['domains', 'Domains'],
    ['how', 'How it works'],
    ['local', 'On this computer'],
    ['benchmarks', 'Benchmarks'],
    ...(hasPhone ? ([['phone', 'Phone']] as [string, string][]) : []),
  ];
  const ids = links.map(([id]) => id).join(',');

  useEffect(() => {
    let raf = 0;
    const update = () => {
      raf = 0;
      const y = window.scrollY;
      const max = document.documentElement.scrollHeight - window.innerHeight;
      setSolid(y > window.innerHeight * 0.12);
      progress.current?.style.setProperty(
        'transform',
        `scaleX(${max > 0 ? Math.min(1, y / max) : 0})`,
      );
      const line = window.innerHeight * 0.45;
      let current: string | null = null;
      for (const id of ids.split(',')) {
        const r = document.getElementById(id)?.getBoundingClientRect();
        if (r && r.top <= line && r.bottom > line) current = id;
      }
      setActive(current);
    };
    const on = () => {
      if (!raf) raf = requestAnimationFrame(update);
    };
    update();
    window.addEventListener('scroll', on, { passive: true });
    window.addEventListener('resize', on);
    return () => {
      window.removeEventListener('scroll', on);
      window.removeEventListener('resize', on);
      if (raf) cancelAnimationFrame(raf);
    };
  }, [ids]);

  const go = (id: string) => (e: React.MouseEvent) => {
    e.preventDefault();
    goToScene(id);
  };

  return (
    <>
      <header className="lnav" data-solid={solid || undefined}>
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
            <a
              key={id}
              href={`#${id}`}
              onClick={go(id)}
              aria-current={active === id ? 'location' : undefined}
            >
              {label}
            </a>
          ))}
        </nav>
        <Link to="/legal" className="lnav__open">
          <span className="lnav__open-long">Open the assistant</span>
          <span className="lnav__open-short">Open</span>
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
        <span className="lnav__progress" aria-hidden="true">
          <i ref={progress} />
        </span>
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
