import { ArrowRight } from 'lucide-react';
import { Link } from 'react-router';
import { BENCHMARKS } from './data';
import { countUp, gsap, ScrollTrigger, useScene } from './scene';

const MAX = 60;

/** A long track with tick marks, big numbers above, a card per model below. */
export function Benchmarks() {
  const ref = useScene<HTMLElement>((root) => {
    ScrollTrigger.create({ id: 'benchmarks', trigger: root, start: 'top top' });
    gsap.from('.bm__head > *', {
      opacity: 0,
      y: 30,
      duration: 0.8,
      stagger: 0.08,
      ease: 'power3.out',
      scrollTrigger: { trigger: root, start: 'top 70%' },
    });
    gsap.from('.bm__fill', {
      scaleX: 0,
      transformOrigin: 'left center',
      duration: 2.0,
      ease: 'power2.inOut',
      scrollTrigger: { trigger: '.bm__track', start: 'top 80%' },
    });
    gsap.from('.bm__card', {
      opacity: 0,
      y: 50,
      duration: 0.9,
      stagger: 0.12,
      ease: 'power3.out',
      scrollTrigger: { trigger: '.bm__cards', start: 'top 85%' },
    });
    gsap.from('.bm__bar > span', {
      scaleX: 0,
      transformOrigin: 'left center',
      duration: 1.3,
      ease: 'power3.out',
      stagger: 0.05,
      scrollTrigger: { trigger: '.bm__cards', start: 'top 80%' },
    });
    root.querySelectorAll<HTMLElement>('.bm__num').forEach((el) => {
      const to = Number(el.dataset['value']);
      ScrollTrigger.create({
        trigger: el,
        start: 'top 85%',
        once: true,
        onEnter: () => {
          countUp(el, to, { decimals: 1, duration: 1.5 });
        },
      });
    });
  });

  return (
    <section ref={ref} id="benchmarks" className="scene bm wash" aria-labelledby="bm-title">
      <div className="bm__head">
        <p className="hud-label">
          Legal domain &middot; 521 clean test questions &middot; higher is better
        </p>
        <h2 id="bm-title" className="display">
          Benchmarks
        </h2>
        <p>
          Results for the Legal domain, the first to be fine-tuned. ROUGE-L measures how closely an
          answer matches the reference answer; citation F1 measures whether it cites the right
          provisions. Fine-tuning on 36.7K Q&amp;A pairs more than doubled the first and moved the
          second from 56 to 81. Other domains will be reported the same way.
        </p>
      </div>

      <div className="bm__track" aria-hidden="true">
        <div className="bm__fill" />
      </div>
      <ol className="bm__cards">
        {BENCHMARKS.map((b) => (
          <li key={b.id} className="bm__card" data-highlight={b.highlight || undefined}>
            <p className="bm__score">
              <span className="display bm__num tnum" data-value={b.rouge}>
                {b.rouge.toFixed(1)}
              </span>
              <span className="hud-label">ROUGE-L</span>
            </p>
            <div className="bm__panel">
              <h3>{b.name}</h3>
              <div className="bm__row">
                <span>ROUGE-L</span>
                <span className="bm__bar" aria-hidden="true">
                  <span style={{ width: `${(b.rouge / MAX) * 100}%` }} />
                </span>
                <b className="tnum">{b.rouge.toFixed(1)}</b>
              </div>
              <div className="bm__row">
                <span>Citation F1</span>
                {b.f1 == null ? (
                  <>
                    <span className="bm__bar bm__bar--none" aria-hidden="true" />
                    <b className="tnum" aria-label="not measured">
                      &ndash;
                    </b>
                  </>
                ) : (
                  <>
                    <span className="bm__bar" aria-hidden="true">
                      <span style={{ width: `${b.f1}%` }} />
                    </span>
                    <b className="tnum">{b.f1.toFixed(1)}</b>
                  </>
                )}
              </div>
            </div>
          </li>
        ))}
      </ol>
      <div className="bm__cta">
        <Link to="/legal" className="cta">
          Try it yourself <ArrowRight size={20} aria-hidden="true" />
        </Link>
      </div>
    </section>
  );
}
