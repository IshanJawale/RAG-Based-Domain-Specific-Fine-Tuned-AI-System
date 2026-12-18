import { ArrowRight } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { usePrefersReducedMotion } from '../lib/hooks';
import { timecode } from '../lib/format';
import { Backdrop } from './Backdrop';
import { DEMO, DOMAIN_BY_ID } from './data';
import { gsap, ScrollTrigger, useScene } from './scene';

const TYPE_MS = 34;
const T_START = 500;
const T_SENT = T_START + DEMO.question.length * TYPE_MS + 350;
const STEP_GAP = 650;
const T_ANSWER = T_SENT + DEMO.steps.length * STEP_GAP + 500;
const ANSWER_MS = 11;
const T_END = T_ANSWER + DEMO.answer.length * ANSWER_MS + 400;

/** Elapsed ms of the scripted demo. It runs while `active`, restarts when it becomes active again. */
function useClock(active: boolean, still: boolean): number {
  const [t, setT] = useState(0);
  useEffect(() => {
    if (still || !active) return undefined;
    const t0 = performance.now();
    const id = setInterval(() => {
      const now = performance.now() - t0;
      setT(Math.min(now, T_END));
      if (now >= T_END) clearInterval(id);
    }, 40);
    return () => {
      clearInterval(id);
      setT(0);
    };
  }, [active, still]);
  return still ? T_END : t;
}

function renderAnswer(text: string) {
  return text.split(/(\[\d\])/g).map((part, i) =>
    /^\[\d\]$/.test(part) ? (
      <span key={i} className="cite">
        {part.slice(1, 2)}
      </span>
    ) : (
      part
    ),
  );
}

/** A scripted copy of the real screen: nothing here calls the API. */
export function DemoWindow({ active }: { active: boolean }) {
  const still = usePrefersReducedMotion();
  const t = useClock(active, still);
  const typed = Math.max(0, Math.min(DEMO.question.length, Math.floor((t - T_START) / TYPE_MS)));
  const sent = t >= T_SENT;
  const stepCount = sent ? Math.min(DEMO.steps.length, Math.floor((t - T_SENT) / STEP_GAP) + 1) : 0;
  const chars = Math.max(0, Math.min(DEMO.answer.length, Math.floor((t - T_ANSWER) / ANSWER_MS)));
  const shown = DEMO.answer.slice(0, chars);
  const live = sent && chars < DEMO.answer.length;
  const cards = (shown.match(/\[\d\]/g) ?? []).length;
  const elapsed = Math.max(0, (t - T_SENT) / 1000);

  return (
    <div
      className="demo"
      role="img"
      aria-label="A scripted preview: the question 'Can I get anticipatory bail before I am arrested?' is answered from Section 482 BNSS, Section 438 CrPC and a Supreme Court judgment."
    >
      <div className="demo__bar" aria-hidden="true">
        <span className={`dot ${live ? 'dot--live' : ''}`} />
        <span className="hud-label">{live ? 'Live' : sent ? 'Ready' : 'Ready'}</span>
        <span className="demo__tc tnum">{live ? timecode(elapsed) : 'Qwen3-VL-4B-Legal'}</span>
      </div>
      <div className="demo__body" aria-hidden="true">
        <div className="demo__q">
          <p>
            {sent ? DEMO.question : DEMO.question.slice(0, typed)}
            {!sent && t > 0 ? <i className="cursor demo__cursor" /> : null}
          </p>
        </div>
        {stepCount > 0 ? (
          <ol className="demo__steps">
            {DEMO.steps.slice(0, stepCount).map((s, i) => (
              <li
                key={s}
                data-state={live && chars === 0 && i === stepCount - 1 ? 'current' : 'done'}
              >
                <i />
                {s}
              </li>
            ))}
          </ol>
        ) : null}
        {chars > 0 ? (
          <p className="demo__a">
            {renderAnswer(shown)}
            {live ? <i className="cursor" /> : null}
          </p>
        ) : null}
      </div>
      <ul className="demo__cards" aria-hidden="true">
        {DEMO.sources.map((s, i) => (
          <li key={s.title} data-shown={i < cards || undefined}>
            <span className="source__n tnum">{i + 1}</span>
            <span className="badge" data-badge={s.badge}>
              {s.badge}
            </span>
            <strong className="display">{s.title}</strong>
            <span className="demo__line">{s.line}</span>
            <span className="relevance">
              <span className="relevance__bar" style={{ width: `${s.rel * 100}%` }} />
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function LegalScene() {
  const [inView, setInView] = useState(false);
  const demoRef = useRef<HTMLDivElement>(null);
  const info = DOMAIN_BY_ID.legal;

  useEffect(() => {
    const el = demoRef.current;
    if (!el) return undefined;
    const io = new IntersectionObserver(([entry]) => setInView(Boolean(entry?.isIntersecting)), {
      threshold: 0.45,
    });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const ref = useScene<HTMLElement>((root) => {
    ScrollTrigger.create({ id: 'legal', trigger: root, start: 'top top' }); // a target for the menu links
    gsap.from('.legal__copy > *', {
      opacity: 0,
      y: 40,
      duration: 0.9,
      stagger: 0.1,
      ease: 'power3.out',
      scrollTrigger: { trigger: root, start: 'top 65%', once: true },
    });
    // the scene's text and demo fade out as the scene leaves, so nothing from it reaches the nav
    gsap.to('.legal__copy, .legal__demo', {
      opacity: 0,
      ease: 'none',
      scrollTrigger: { trigger: root, start: 'bottom 72%', end: 'bottom 34%', scrub: true },
    });
    gsap.from('.demo', {
      opacity: 0,
      y: 60,
      duration: 1.1,
      ease: 'power3.out',
      scrollTrigger: { trigger: root, start: 'top 60%', once: true },
    });
  });

  return (
    <section
      ref={ref}
      id="legal"
      className="scene legal dscene"
      data-domain="legal"
      aria-labelledby="legal-title"
    >
      <Backdrop domain="legal" />
      <div className="legal__copy">
        <p className="hud-label dscene__kicker">
          <span className="tnum">Domain 01</span>
          <span className="dscene__status">
            <span className="dot dot--ok" aria-hidden="true" /> Live now
          </span>
        </p>
        <h2 id="legal-title" className="display legal__title">
          Bail? Notice?
          <br />
          Ask first.
        </h2>
        <p className="legal__text">{info.blurb}</p>
        <ul className="legal__tags" aria-label="Capabilities">
          {info.does.map((t) => (
            <li key={t}>{t}</li>
          ))}
        </ul>
        <p className="dscene__src">
          <b>Sources</b> {info.sources}
        </p>
        <Link to="/legal" className="cta">
          Open the legal assistant <ArrowRight size={20} aria-hidden="true" />
        </Link>
      </div>
      <div ref={demoRef} className="legal__demo">
        <DemoWindow active={inView} />
      </div>
      <p className="scene-label" aria-hidden="true">
        <i />
        LEGAL
      </p>
    </section>
  );
}
