import { ArrowRight } from 'lucide-react';
import { useMemo } from 'react';
import { Link } from 'react-router';
import { MODEL_CHIPS, STATUTES } from './data';
import { gsap, useScene } from './scene';

const ROWS = 9;

/** The wall: nine rows of real provision titles drifting in alternating directions. */
function Wall() {
  const rows = useMemo(() => {
    return Array.from({ length: ROWS }, (_, r) => {
      // a different slice and order per row so the wall never repeats in lockstep
      const list = STATUTES.filter((_, i) => i % ROWS === r || i % (ROWS + 3) === r);
      return list.length ? list : STATUTES.slice(r, r + 14);
    });
  }, []);
  return (
    <div className="hero__wall" aria-hidden="true">
      {rows.map((titles, r) => (
        <div key={r} className="hero__row" data-dir={r % 2 ? 'rev' : 'fwd'} data-tone={r % 3}>
          <div className="hero__strip">
            {[0, 1].map((copy) => (
              <span key={copy} className="hero__run">
                {titles.map((t, i) => (
                  <span key={`${copy}-${i}`}>{t}</span>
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
  const ref = useScene<HTMLElement>((root) => {
    const tl = gsap.timeline({ defaults: { ease: 'power3.out' } });
    tl.from('.hero__label', { opacity: 0, y: 14, duration: 0.8 })
      .from('.hero__title span', { yPercent: 105, opacity: 0, duration: 1, stagger: 0.12 }, '-=0.4')
      .from('.hero__sub', { opacity: 0, y: 16, duration: 0.8 }, '-=0.5')
      .from('.hero__cta', { opacity: 0, y: 16, duration: 0.7 }, '-=0.5')
      .from('.hero__chips', { opacity: 0, y: 14, duration: 0.6 }, '-=0.4')
      .from('.hero__scroll', { opacity: 0, duration: 1 }, '-=0.2');
    gsap.to('.hero__content', {
      yPercent: -8,
      opacity: 0.2,
      ease: 'none',
      scrollTrigger: { trigger: root, start: 'top top', end: 'bottom top', scrub: true },
    });
  });

  return (
    <section ref={ref} id="top" className="hero" aria-labelledby="hero-title">
      <Wall />
      <div className="hero__shade" aria-hidden="true" />
      <div className="hero__content">
        <p className="hud-label hero__label">Domain-adapted AI &middot; on your own hardware</p>
        <h1 id="hero-title" className="display hero__title">
          <span>Indian law,</span> <span>answered.</span>
        </h1>
        <p className="hero__sub">
          A fine-tuned model reads 5.68 million passages of Acts and judgments, shows its sources,
          and drafts the notice. It runs on this computer.
        </p>
        <Link to="/legal" className="cta hero__cta">
          Open the legal assistant <ArrowRight size={20} aria-hidden="true" />
        </Link>
        <ul className="hero__chips" aria-label="Models">
          {MODEL_CHIPS.map((m) => (
            <li key={m.name} className="hero__chip">
              <span className="hud-label">{m.note}</span>
              <strong>{m.name}</strong>
            </li>
          ))}
        </ul>
      </div>
      <div className="hero__scroll hud-label" aria-hidden="true">
        <span>Scroll</span>
        <i />
      </div>
    </section>
  );
}
