import { useMemo, useRef } from 'react';
import { timecodeFrames } from '../lib/format';
import { PIPELINE_COUNT } from './data';
import { clamp, gsap, useScene } from './scene';

const DURATION = 6.48; // seconds: a typical answer, question to finished text

function passages(p: number): number {
  const pts = PIPELINE_COUNT;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1];
    const b = pts[i];
    if (a && b && p <= b.at) {
      const k = (p - a.at) / (b.at - a.at || 1);
      return Math.pow(10, Math.log10(a.value) + (Math.log10(b.value) - Math.log10(a.value)) * k);
    }
  }
  return pts[pts.length - 1]?.value ?? 0;
}

const DOTS = Array.from({ length: 26 * 11 }, (_, i) => i);
const LIT = new Set([
  3, 17, 22, 41, 58, 63, 77, 90, 104, 119, 131, 146, 150, 168, 175, 189, 203, 214, 228, 240, 251,
  262, 271, 280, 12, 33, 47, 71, 96, 111, 124, 139, 158, 181, 196, 209, 221, 236, 249, 258, 267,
  277, 8, 52, 85, 133, 163, 192, 231, 255,
]);

function Frame({
  n,
  label,
  className = '',
  children,
}: {
  n: string;
  label: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <figure className={`vf__frame ${className}`}>
      <figcaption className="hud-label vf__cap">
        <span className="tnum">{n}</span> / {label}
      </figcaption>
      {children}
    </figure>
  );
}

/** Pinned viewfinder: vertical scroll moves a row of framed stages sideways, with a REC HUD and ruler. */
export function Viewfinder() {
  const tcRef = useRef<HTMLSpanElement>(null);
  const countRef = useRef<HTMLSpanElement>(null);
  const rulerRef = useRef<HTMLDivElement>(null);
  const ticks = useMemo(() => Array.from({ length: 160 }, (_, i) => i), []);

  const ref = useScene<HTMLElement>((root) => {
    const track = root.querySelector<HTMLElement>('.vf__track');
    const ruler = rulerRef.current;
    const tc = tcRef.current;
    const count = countRef.current;
    if (!track || !ruler || !tc || !count) return undefined;
    root.classList.add('is-pinned');
    const dist = () => Math.max(0, track.scrollWidth - window.innerWidth);
    // a pin is never longer than about one and a half screens: the track moves faster than the scroll
    const length = () => Math.min(dist() * 0.8 + 120, window.innerHeight * 1.35);
    const rulerDist = () => Math.max(0, ruler.scrollWidth - window.innerWidth * 0.5);

    gsap.to(track, {
      x: () => -dist(),
      ease: 'none',
      scrollTrigger: {
        id: 'how',
        trigger: root,
        start: 'top top',
        end: () => `+=${length()}`,
        pin: true,
        scrub: 0.6,
        invalidateOnRefresh: true,
        // the floating "Ask SEVA" pill would sit on the ruler
        onToggle: (self) =>
          document.documentElement.classList.toggle('in-viewfinder', self.isActive),
        onUpdate: (self) => {
          const p = clamp(self.progress, 0, 1);
          tc.textContent = timecodeFrames(p * DURATION);
          count.textContent = Math.round(passages(p)).toLocaleString('en-US');
          ruler.style.transform = `translate3d(${-p * rulerDist()}px,0,0)`;
        },
      },
    });
    return () => {
      root.classList.remove('is-pinned');
      document.documentElement.classList.remove('in-viewfinder');
      ruler.style.transform = '';
    };
  });

  return (
    <section ref={ref} id="how" className="scene vf" aria-labelledby="vf-title">
      <div className="vf__hud vf__hud--top" aria-hidden="true">
        <span className="vf__rec">
          <span className="dot dot--live" /> REC{' '}
          <span ref={tcRef} className="tnum vf__tc">
            00:00:00:00
          </span>
        </span>
        <span className="hud-label">Pipeline &middot; shown with the Legal domain</span>
      </div>
      <div className="vf__stage">
        <div className="vf__track">
          <div className="vf__intro">
            <p className="hud-label">One question, six stages</p>
            <h2 id="vf-title" className="display">
              How an answer
              <br />
              is made
            </h2>
            <p>
              Every domain runs the same pipeline. Shown here with Legal: from 5.68 million passages
              to five, in about six seconds, on one laptop GPU.
            </p>
          </div>

          <Frame n="01" label="Question" className="vf__f1">
            <div className="mock mock--composer">
              <p>
                What is the procedure for anticipatory bail under Section 438 CrPC and its BNSS
                equivalent?
              </p>
              <div className="mock__row">
                <span className="chip">
                  <span className="chip__dot" /> Qwen3-VL-4B-Legal
                </span>
                <span className="send mock__send" />
              </div>
            </div>
            <p className="vf__note">Typed in plain words. Follow-ups use the last few messages.</p>
          </Frame>

          <Frame n="02" label="Router" className="vf__f2">
            <dl className="mock mock--kv">
              <div>
                <dt>Router plan</dt>
                <dd>Corpus and web</dd>
              </div>
              <div>
                <dt>Intent</dt>
                <dd>Bare act, statute or section</dd>
              </div>
              <div>
                <dt>Evidence</dt>
                <dd>Hybrid (local + web)</dd>
              </div>
              <div>
                <dt>Searched as</dt>
                <dd>anticipatory bail Section 438 CrPC Section 482 BNSS procedure</dd>
              </div>
            </dl>
            <p className="vf__note">
              A small router decides which domain library to search and whether the web is needed.
            </p>
          </Frame>

          <Frame n="03" label="Retrieval (LanceDB)" className="vf__f3">
            <div className="mock mock--dots" aria-hidden="true">
              {DOTS.map((i) => (
                <i key={i} data-lit={LIT.has(i) || undefined} />
              ))}
            </div>
            <p className="vf__big display">
              5,680,000 <span>&rarr;</span> 50
            </p>
            <p className="vf__note">
              Vector search with BGE-small over the domain library: here, Acts, Supreme Court and
              High Court judgments.
            </p>
          </Frame>

          <Frame n="04" label="Rerank (cross-encoder)" className="vf__f4">
            <ol className="mock mock--rank">
              {[
                ['Section 482, BNSS, 2023', 96],
                ['Section 438, CrPC, 1973', 95],
                ['Sushila Aggarwal v. State (NCT of Delhi)', 92],
                ['Gurbaksh Singh Sibbia v. State of Punjab', 82],
                ['Anticipatory bail under BNSS: what changed', 40],
              ].map(([t, v]) => (
                <li key={String(t)}>
                  <span>{t}</span>
                  <span className="relevance">
                    <span className="relevance__bar" style={{ width: `${v}%` }} />
                  </span>
                </li>
              ))}
            </ol>
            <p className="vf__big display">
              50 <span>&rarr;</span> 5
            </p>
          </Frame>

          <Frame n="05" label="Fine-tuned Qwen3-VL" className="vf__f5">
            <div className="mock mock--stream">
              <p>
                Anticipatory bail is a direction to release a person on bail{' '}
                <strong>before arrest</strong>&hellip;
                <span className="cite">1</span>
                <i className="cursor" />
              </p>
            </div>
            <ul className="vf__stats">
              <li>
                <strong className="display">~91</strong>
                <span>tokens per second</span>
              </li>
              <li>
                <strong className="display">0.7%</strong>
                <span>of weights trained (RS-LoRA)</span>
              </li>
            </ul>
          </Frame>

          <Frame n="06" label="Documents" className="vf__f6">
            <div className="mock mock--sheet" aria-hidden="true">
              <b>NOTICE UNDER SECTION 80 CPC</b>
              <i />
              <i />
              <span>
                To, <mark>[&#9679;]</mark>
              </span>
              <i />
              <i className="short" />
              <span>
                Sub: unpaid compensation of Rs. <mark>[&#9679;]</mark>
              </span>
              <i />
              <i className="short" />
            </div>
            <p className="vf__note">
              Blanks stay amber until you fill them in. One click downloads the .docx.
            </p>
          </Frame>
          <div className="vf__tail" aria-hidden="true" />
        </div>
      </div>
      <div className="vf__hud vf__hud--bottom" aria-hidden="true">
        <div className="vf__counter">
          <span ref={countRef} className="display tnum vf__count">
            5,680,000
          </span>
          <span className="hud-label">passages considered</span>
        </div>
        <div className="vf__needle" />
        <div className="vf__rulerwrap">
          <div ref={rulerRef} className="vf__ruler">
            {ticks.map((i) => (
              <i key={i} data-major={i % 10 === 0 || undefined} data-mid={i % 5 === 0 || undefined}>
                {i % 10 === 0 ? <span className="tnum">{i / 10}</span> : null}
              </i>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
