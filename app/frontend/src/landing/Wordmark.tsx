import { useRef } from 'react';
import { clamp, countUp, gsap, useScene } from './scene';

const TOTAL = 5_680_000;
const FACTS: [string, string][] = [
  ['128K', 'statutory sections'],
  ['5.5M', 'judgment chunks'],
  ['36.7K', 'Legal Q&A pairs to train on'],
];

/** Pinned black screen: an outlined SEVA lit by a spotlight that follows the scroll and the cursor. */
export function Wordmark() {
  const countRef = useRef<HTMLSpanElement>(null);
  const ref = useScene<HTMLElement>((root) => {
    const stage = root.querySelector<HTMLElement>('.wm__stage');
    const count = countRef.current;
    if (!stage || !count) return undefined;
    root.classList.add('is-pinned');

    const spot = { x: 0.1, y: 0.5 };
    let usingPointer = false;
    const paint = () => {
      stage.style.setProperty('--sx', `${(spot.x * 100).toFixed(2)}%`);
      stage.style.setProperty('--sy', `${(spot.y * 100).toFixed(2)}%`);
    };
    paint();

    const onMove = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      const r = stage.getBoundingClientRect();
      usingPointer = true;
      gsap.to(spot, {
        x: clamp((e.clientX - r.left) / r.width, 0, 1),
        y: clamp((e.clientY - r.top) / r.height, 0, 1),
        duration: 0.7,
        ease: 'power3.out',
        overwrite: true,
        onUpdate: paint,
      });
    };
    stage.addEventListener('pointermove', onMove);

    let counted = false;
    let countTween: gsap.core.Tween | null = null;
    const tl = gsap.timeline({
      defaults: { ease: 'none' },
      scrollTrigger: {
        id: 'wordmark',
        trigger: root,
        start: 'top top',
        end: '+=80%',
        pin: true,
        scrub: 0.5,
        onUpdate: (self) => {
          if (!usingPointer) {
            // until the cursor takes over, the light sweeps across with the scroll
            spot.x = 0.1 + 0.8 * clamp(self.progress / 0.55, 0, 1);
            spot.y = 0.5 + 0.06 * Math.sin(self.progress * 9);
            paint();
          }
          if (self.progress > 0.52 && !counted) {
            counted = true;
            countTween?.kill();
            countTween = countUp(count, TOTAL, { duration: 1.9 });
          } else if (self.progress < 0.38 && counted) {
            counted = false;
            countTween?.kill();
            count.textContent = '0';
          }
        },
      },
    });
    count.textContent = '0';
    tl.to('.wm__word', { opacity: 0.18, scale: 0.9, yPercent: -14, duration: 0.35 }, 0.5)
      .fromTo('.wm__reveal', { opacity: 0, y: 50 }, { opacity: 1, y: 0, duration: 0.3 }, 0.52)
      .from('.wm__facts li', { opacity: 0, y: 24, stagger: 0.04, duration: 0.15 }, 0.7)
      .to({}, { duration: 0.2 });

    return () => {
      stage.removeEventListener('pointermove', onMove);
      root.classList.remove('is-pinned');
      count.textContent = TOTAL.toLocaleString('en-US');
    };
  });

  return (
    <section ref={ref} id="wordmark" className="scene wm" aria-labelledby="wm-count">
      <div className="wm__stage">
        <div className="wm__glow" aria-hidden="true" />
        <div className="wm__word" aria-hidden="true">
          <span className="outline-word wm__outline">SEVA</span>
        </div>
        <div className="wm__word wm__word--lit" aria-hidden="true">
          <span className="outline-word wm__outline wm__outline--lit">SEVA</span>
        </div>
        <div className="wm__reveal">
          <p className="hud-label">Domain 01 &middot; passages in the Legal library</p>
          <p id="wm-count" className="display wm__count tnum">
            <span ref={countRef}>{TOTAL.toLocaleString('en-US')}</span>
          </p>
          <p className="wm__sub">Acts &middot; Supreme Court &middot; High Courts</p>
          <ul className="wm__facts">
            {FACTS.map(([n, label]) => (
              <li key={label}>
                <strong className="display">{n}</strong>
                <span>{label}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
