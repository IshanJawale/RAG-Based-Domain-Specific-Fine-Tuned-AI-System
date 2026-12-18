import { ArrowRight } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router';
import { usePrefersReducedMotion } from '../lib/hooks';
import { DomainArt } from './art';
import { useInView } from './art/common';
import { DOMAINS, MODEL_CHIPS, WALL } from './data';
import { gsap, goToScene, useScene } from './scene';

const ROWS = 9;
const CYCLE_MS = 4800;

/** The wall: nine rows of real provision and standard titles from all four domains, drifting. */
function Wall() {
  const rows = useMemo(
    () =>
      Array.from({ length: ROWS }, (_, r) => {
        const list = WALL.filter((_, i) => (i + r * 2) % ROWS === 0 || (i * 7 + r) % 29 === 0);
        return list.length ? list : WALL.slice(r, r + 14);
      }),
    [],
  );
  return (
    <div className="hero__wall" aria-hidden="true">
      {rows.map((items, r) => (
        <div key={r} className="hero__row" data-dir={r % 2 ? 'rev' : 'fwd'}>
          <div className="hero__strip">
            {[0, 1].map((copy) => (
              <span key={copy} className="hero__run">
                {items.map((it, i) => (
                  <span key={`${copy}-${i}`} data-d={it.d}>
                    {it.text}
                  </span>
                ))}
              </span>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

export function Hero() {
  const reduced = usePrefersReducedMotion();
  const [rootRef, inView] = useInView<HTMLElement>('0px');
  const [state, setState] = useState({ cur: 0, prev: 0, manual: false });
  const { cur, prev, manual } = state;

  // the domain cycles by itself while the hero is on screen, until the visitor picks one
  useEffect(() => {
    if (!inView || reduced || manual) return undefined;
    const id = setInterval(
      () => setState((s) => ({ ...s, prev: s.cur, cur: (s.cur + 1) % DOMAINS.length })),
      CYCLE_MS,
    );
    return () => clearInterval(id);
  }, [inView, reduced, manual]);

  const pick = (i: number) => setState((s) => ({ cur: i, prev: s.cur, manual: true }));

  const sceneRef = useScene<HTMLElement>((root) => {
    const tl = gsap.timeline({ defaults: { ease: 'power3.out' } });
    tl.from('.hero__label', { opacity: 0, y: 14, duration: 0.8 })
      .from('.hero__title span', { yPercent: 105, opacity: 0, duration: 1, stagger: 0.12 }, '-=0.4')
      .from('.hero__domains', { opacity: 0, y: 14, duration: 0.7 }, '-=0.5')
      .from('.hero__sub', { opacity: 0, y: 16, duration: 0.8 }, '-=0.5')
      .from('.hero__actions', { opacity: 0, y: 16, duration: 0.7 }, '-=0.5')
      .from('.hero__chips', { opacity: 0, y: 14, duration: 0.6 }, '-=0.4');
    gsap.to('.hero__content', {
      yPercent: -6,
      opacity: 0.35,
      ease: 'none',
      scrollTrigger: { trigger: root, start: 'top top', end: 'bottom top', scrub: true },
    });
  });

  const domain = DOMAINS[cur] ?? DOMAINS[0];
  return (
    <section
      ref={(el) => {
        rootRef.current = el;
        sceneRef.current = el;
      }}
      id="top"
      className="hero"
      data-domain={domain?.id}
      aria-labelledby="hero-title"
    >
      <div className="hero__arts" aria-hidden="true">
        {DOMAINS.map((d, i) => (
          <div key={d.id} className="hero__art" data-on={i === cur || undefined}>
            <DomainArt domain={d.id} run={inView && (i === cur || (i === prev && !reduced))} />
          </div>
        ))}
      </div>
      <Wall />
      <div className="hero__shade" aria-hidden="true" />
      <div className="hero__content">
        <p className="hud-label hero__label">Domain-adapted AI &middot; on your own hardware</p>
        <h1 id="hero-title" className="display hero__title">
          <span>Expert AI,</span> <span>on your own machine.</span>
        </h1>
        <div className="hero__domains" role="group" aria-label="Domains">
          {DOMAINS.map((d, i) => (
            <button
              key={d.id}
              type="button"
              data-domain={d.id}
              aria-pressed={i === cur}
              onClick={() => pick(i)}
            >
              <span className="tnum">{d.num}</span>
              <strong>{d.word}</strong>
              <em>{d.status === 'live' ? 'Live' : 'Coming soon'}</em>
            </button>
          ))}
        </div>
        <p className="hero__sub">
          SEVA AI fine-tunes an open model on a field&rsquo;s own documents, then runs it on your
          computer and shows the source of every answer. Law is live today; medicine, engineering
          and finance are next.
        </p>
        <div className="hero__actions">
          <Link to="/legal" className="cta hero__cta">
            Open the legal assistant <ArrowRight size={20} aria-hidden="true" />
          </Link>
          <a
            href="#domains"
            className="cta cta--ghost"
            onClick={(e) => {
              e.preventDefault();
              goToScene('domains');
            }}
          >
            See the domains
          </a>
        </div>
        <ul className="hero__chips" aria-label="Models">
          {MODEL_CHIPS.map((m) => (
            <li key={m.name} className="hero__chip">
              <span className="hud-label">{m.note}</span>
              <strong>{m.name}</strong>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
