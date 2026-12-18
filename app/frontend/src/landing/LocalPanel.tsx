import { useRef } from 'react';
import { Backdrop } from './Backdrop';
import { countUp, gsap, ScrollTrigger, useScene } from './scene';

/** "Runs on this computer": a wide readout frame on the left, headline and paragraph on the right. */
export function LocalPanel() {
  const vramRef = useRef<HTMLSpanElement>(null);
  const speedRef = useRef<HTMLSpanElement>(null);
  const ref = useScene<HTMLElement>((root) => {
    const vram = vramRef.current;
    const speed = speedRef.current;
    ScrollTrigger.create({ id: 'local', trigger: root, start: 'top top' });
    gsap.from('.local__frame', {
      opacity: 0,
      y: 60,
      duration: 1.1,
      ease: 'power3.out',
      scrollTrigger: { trigger: root, start: 'top 65%' },
    });
    gsap.from('.local__copy > *', {
      opacity: 0,
      y: 30,
      duration: 0.9,
      stagger: 0.1,
      ease: 'power3.out',
      scrollTrigger: { trigger: root, start: 'top 60%' },
    });
    gsap.from('.local__bar > span', {
      scaleX: 0,
      transformOrigin: 'left center',
      duration: 1.6,
      ease: 'power3.out',
      stagger: 0.15,
      scrollTrigger: {
        trigger: root,
        start: 'top 55%',
        onEnter: () => {
          if (vram) countUp(vram, 5.96, { decimals: 2, duration: 1.6 });
          if (speed) countUp(speed, 91, { duration: 1.6 });
        },
      },
    });
  });

  return (
    <section
      ref={ref}
      id="local"
      className="scene local dscene"
      data-domain="legal"
      aria-labelledby="local-title"
    >
      <Backdrop domain="hardware" className="backdrop--right" />
      <div className="local__frame">
        <p className="hud-label local__cap">
          Readout &middot; 8 GB laptop GPU &middot; Legal domain models
        </p>
        <dl className="local__grid">
          <div>
            <dt>Peak VRAM, Legal 8B model, 4-bit</dt>
            <dd className="display tnum">
              <span ref={vramRef}>5.96</span> <small>GB</small>
            </dd>
            <div className="local__bar" aria-hidden="true">
              <span style={{ width: '74.5%' }} />
            </div>
          </div>
          <div>
            <dt>Speed, Legal 4B GGUF</dt>
            <dd className="display tnum">
              ~<span ref={speedRef}>91</span> <small>tokens / s</small>
            </dd>
            <div className="local__bar" aria-hidden="true">
              <span style={{ width: '60%' }} />
            </div>
          </div>
          <div>
            <dt>Weights fine-tuned (RS-LoRA)</dt>
            <dd className="display tnum">
              0.7<small>%</small>
            </dd>
            <div className="local__bar" aria-hidden="true">
              <span style={{ width: '0.7%', minWidth: '3px' }} />
            </div>
          </div>
        </dl>
      </div>
      <div className="local__copy">
        <p className="hud-label">No cloud required &middot; every domain</p>
        <h2 id="local-title" className="display local__title">
          Runs on
          <br />
          this computer.
        </h2>
        <p>
          Each domain is a fine-tuned model plus its own document library, quantised to 4 bits and
          served by llama.cpp from your own disk. Your questions and the passages searched for them
          stay on the machine unless you switch web search on. The figures on the left are measured
          on the Legal models.
        </p>
      </div>
    </section>
  );
}
