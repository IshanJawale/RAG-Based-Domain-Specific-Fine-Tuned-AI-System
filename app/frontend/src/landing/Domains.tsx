import { DOMAINS } from './data';
import { gsap, useScene } from './scene';

/** Medicine, Engineering and Finance: darker scenes, one after another while the screen stays pinned. */
export function Domains() {
  const ref = useScene<HTMLElement>((root) => {
    root.classList.add('is-pinned');
    const panels = gsap.utils.toArray<HTMLElement>('.dom__panel', root);
    const ticks = gsap.utils.toArray<HTMLElement>('.dom__tick', root);
    gsap.set(panels.slice(1), { opacity: 0 });
    const tl = gsap.timeline({
      defaults: { ease: 'none' },
      scrollTrigger: {
        id: 'domains',
        trigger: root,
        start: 'top top',
        end: '+=260%',
        pin: true,
        scrub: 0.5,
      },
    });
    panels.forEach((panel, i) => {
      const next = panels[i + 1];
      const at = i * 1.4;
      tl.fromTo(
        panel.querySelectorAll('.dom__name, .dom__body > *'),
        { yPercent: 12, opacity: 0 },
        { yPercent: 0, opacity: 1, stagger: 0.04, duration: 0.5 },
        at === 0 ? 0 : at + 0.3,
      );
      if (next) {
        tl.to(panel, { opacity: 0, yPercent: -6, duration: 0.45 }, at + 1.0);
        tl.to(next, { opacity: 1, duration: 0.45 }, at + 1.0);
      }
      tl.to(ticks[i] ?? [], { '--on': 1, duration: 0.1 } as gsap.TweenVars, at);
    });
    tl.to({}, { duration: 0.4 });
    return () => root.classList.remove('is-pinned');
  });

  return (
    <section ref={ref} id="domains" className="scene dom" aria-label="Next domains">
      <ol className="dom__ticks" aria-hidden="true">
        {DOMAINS.map((d, i) => (
          <li key={d.id} className="dom__tick">
            <span className="tnum">0{i + 2}</span>
          </li>
        ))}
      </ol>
      {DOMAINS.map((d) => (
        <article key={d.id} className="dom__panel" aria-labelledby={`dom-${d.id}`}>
          <p className="hud-label dom__soon">
            <span className="dot dot--warm" aria-hidden="true" /> Coming soon
          </p>
          <h2 id={`dom-${d.id}`} className="display dom__name">
            {d.name}
          </h2>
          <div className="dom__body">
            <p>{d.blurb}</p>
            <ul className="legal__tags">
              {d.tags.map((t) => (
                <li key={t}>{t}</li>
              ))}
            </ul>
          </div>
          <p className="scene-label" aria-hidden="true">
            <i />
            {d.name.toUpperCase()}
          </p>
        </article>
      ))}
    </section>
  );
}
