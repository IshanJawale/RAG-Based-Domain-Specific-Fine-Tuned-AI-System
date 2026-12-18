import { useState } from 'react';
import { DomainArt } from './art';
import { useInView } from './art/common';
import { DOMAINS } from './data';
import { gsap, type ScrollTrigger, useScene } from './scene';

const NEXT = DOMAINS.filter((d) => d.status === 'soon');

// timeline, in arbitrary units: hold a panel, take its text away, cross-fade the artwork, bring the next
// text in. The text of two panels is never on screen together: out finishes before in begins.
const HOLD = 1;
const OUT = 0.3;
const IN = 0.35;
const CYCLE = HOLD + OUT + IN;

/**
 * Medicine, Engineering and Finance: one pinned screen, one domain after another. Each panel is a full-bleed
 * artwork plus its copy; outside its own window a panel is fully hidden (opacity 0 and visibility hidden).
 */
export function Domains() {
  const [active, setActive] = useState(0); // index in NEXT
  const [ioRef, inView] = useInView<HTMLDivElement>('0px');

  const ref = useScene<HTMLElement>((root) => {
    root.classList.add('is-pinned');
    const bgs = gsap.utils.toArray<HTMLElement>('.dom__bg', root);
    const copies = gsap.utils.toArray<HTMLElement>('.dom__copy', root);
    const mains = gsap.utils.toArray<HTMLElement>('.dom__main', root);

    // panel 0 is the starting state: fully there at the first pixel of the pin, never "fading in"
    gsap.set(bgs.slice(1), { autoAlpha: 0 });
    gsap.set(copies.slice(1), { autoAlpha: 0 });
    gsap.set(mains.slice(1), { y: 28 });

    const tl = gsap.timeline({
      defaults: { ease: 'none' },
      scrollTrigger: {
        id: 'more',
        trigger: root,
        start: 'top top',
        end: '+=130%',
        pin: true,
        scrub: 0.5,
        onUpdate: (self) => {
          const t = self.progress * tl.duration();
          setActive(Math.max(0, Math.min(NEXT.length - 1, Math.floor((t + OUT) / CYCLE))));
        },
      },
    });
    tl.to({}, { duration: HOLD });
    NEXT.forEach((_, i) => {
      const nextBg = bgs[i + 1];
      const nextCopy = copies[i + 1];
      const at = tl.duration();
      if (nextBg && nextCopy) {
        tl.to(copies[i] ?? [], { autoAlpha: 0, duration: OUT, ease: 'power1.in' }, at);
        tl.to(mains[i] ?? [], { y: -28, duration: OUT, ease: 'power1.in' }, at);
        tl.to(nextBg, { autoAlpha: 1, duration: OUT + IN }, at);
        tl.to(nextCopy, { autoAlpha: 1, duration: IN, ease: 'power1.out' }, at + OUT);
        tl.to(mains[i + 1] ?? [], { y: 0, duration: IN, ease: 'power1.out' }, at + OUT);
        tl.to(bgs[i] ?? [], { autoAlpha: 0, duration: 0.001 }, at + OUT + IN);
        tl.to({}, { duration: HOLD }, at + OUT + IN);
      }
    });
    tl.to({}, { duration: 0.25 });
    const pin = tl.scrollTrigger as ScrollTrigger;
    // when the pin lets go, the last panel's text fades before it can slide under the nav
    gsap.to('.dom__main, .dom .scene-label', {
      opacity: 0,
      ease: 'none',
      scrollTrigger: {
        trigger: root,
        start: () => pin.end,
        end: () => pin.end + window.innerHeight * 0.38,
        scrub: true,
        invalidateOnRefresh: true,
      },
    });
    return () => root.classList.remove('is-pinned');
  });

  return (
    <section ref={ref} id="more-domains" className="scene dom" aria-label="Coming next">
      <div ref={ioRef} className="dom__stage">
        <ol className="dom__ticks" aria-hidden="true">
          <li className="dom__tick" data-done>
            <span className="tnum">01</span>
          </li>
          {NEXT.map((d, i) => (
            <li key={d.id} className="dom__tick" data-on={i === active || undefined}>
              <span className="tnum">{d.num}</span>
            </li>
          ))}
        </ol>
        {NEXT.map((d, i) => (
          <article
            key={d.id}
            className="dom__panel"
            data-domain={d.id}
            aria-labelledby={`dom-${d.id}`}
          >
            <div className="dom__bg" aria-hidden="true">
              <div className="backdrop">
                <DomainArt domain={d.id} run={inView && Math.abs(i - active) <= 1} />
                <div className="backdrop__scrim" />
              </div>
            </div>
            <div className="dom__copy">
              <div className="dom__main">
                <p className="hud-label dscene__kicker">
                  <span className="tnum">Domain {d.num}</span>
                  <span className="dom__soon dscene__status">
                    <span className="dot dot--warm" aria-hidden="true" /> Coming soon
                  </span>
                </p>
                <h2 id={`dom-${d.id}`} className="display dom__name">
                  {d.name}
                </h2>
                <div className="dom__body">
                  <p>{d.blurb}</p>
                  <ul className="legal__tags" aria-label="What it will do">
                    {d.does.map((t) => (
                      <li key={t}>{t}</li>
                    ))}
                  </ul>
                  <p className="dscene__src">
                    <b>Planned sources</b> {d.sources}
                  </p>
                </div>
              </div>
              <p className="scene-label" aria-hidden="true">
                <i />
                {d.name.toUpperCase()}
              </p>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
