import type { CSSProperties } from 'react';
import { ArtFrame, rng } from './common';
import { Particles } from './Particles';

const LINES = [
  'Article 21. No person shall be deprived of his life or personal liberty except according to procedure established by law.',
  'Section 482, BNSS. Direction for grant of bail to person apprehending arrest.',
  'Article 14. The State shall not deny to any person equality before the law.',
  'Section 138, Negotiable Instruments Act. Dishonour of cheque for insufficiency of funds in the account.',
  'Section 73, Indian Contract Act. Compensation for loss or damage caused by breach of contract.',
  'Article 226. Power of High Courts to issue certain writs.',
  'Section 80, Code of Civil Procedure. Notice.',
  'Section 5, Limitation Act. Extension of prescribed period in certain cases.',
];

interface Drift {
  text: string;
  x: number;
  y: number;
  size: number;
}

/** Two depth layers of statute text rising slowly; every item is listed twice for a seamless loop. */
function textLayer(seed: number, count: number, size: [number, number]): Drift[] {
  const r = rng(seed);
  return Array.from({ length: count }, (_, i) => ({
    text: LINES[(i * 3 + seed) % LINES.length] ?? '',
    x: -4 + r() * 70,
    y: (i / count) * 50 + r() * 4,
    size: size[0] + r() * (size[1] - size[0]),
  }));
}

const FAR = textLayer(3, 9, [15, 20]);
const NEAR = textLayer(11, 5, [22, 30]);

function Drifting({ items, className }: { items: Drift[]; className: string }) {
  return (
    <div className={`lg-text ${className}`}>
      <div className="lg-text__belt">
        {[0, 50].map((shift) =>
          items.map((d, i) => (
            <span
              key={`${shift}-${i}`}
              style={{
                left: `${d.x}%`,
                top: `${d.y + shift}%`,
                fontSize: `calc(var(--u) * ${d.size})`,
              }}
            >
              {d.text}
            </span>
          )),
        )}
      </div>
    </div>
  );
}

const PAGES = [
  { x: 6, y: 62, w: 120, r: -14, d: 0, blur: 3, a: 0.5 },
  { x: 30, y: 14, w: 96, r: 9, d: -6, blur: 4, a: 0.4 },
  { x: 48, y: 74, w: 150, r: 20, d: -3, blur: 2, a: 0.6 },
  { x: 58, y: 8, w: 110, r: -22, d: -9, blur: 3, a: 0.45 },
  { x: 90, y: 66, w: 170, r: 12, d: -12, blur: 5, a: 0.55 },
  { x: 76, y: 30, w: 84, r: -8, d: -4, blur: 1, a: 0.7 },
];

const COLUMNS = [740, 870, 1000, 1080, 1210, 1340];

/** Where each shaft of light leaves the top of the picture, relative to the temple */
const RAYS = [-520, -330, -190, -70, 40, 160, 300, 460, 640];

function Rays({ className, flip }: { className: string; flip?: boolean }) {
  return (
    <svg className={`lg-rays ${className}`} viewBox="0 0 1600 900" preserveAspectRatio="none">
      <defs>
        <linearGradient id={`ray-${className}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#bfe3ff" stopOpacity="0.55" />
          <stop offset="0.55" stopColor="#6db4ff" stopOpacity="0.14" />
          <stop offset="1" stopColor="#4DA3FF" stopOpacity="0" />
        </linearGradient>
      </defs>
      {RAYS.map((x, i) => {
        const w = 40 + ((i * 37) % 70);
        const sx = flip ? -x : x;
        return (
          <polygon
            key={i}
            points={`${1040 + sx * 0.06 - w * 0.12},-40 ${1040 + sx * 0.06 + w * 0.12},-40 ${1040 + sx + w},960 ${1040 + sx - w},960`}
            fill={`url(#ray-${className})`}
            opacity={0.5 + ((i * 13) % 5) / 10}
          />
        );
      })}
    </svg>
  );
}

function Floor() {
  const lines: number[] = [];
  for (let i = -14; i <= 14; i++) lines.push(1040 + i * 190);
  const rows = [0, 1, 2, 3, 4, 5, 6].map((n) => 740 + Math.pow(n / 6, 1.7) * 160);
  return (
    <g className="lg-floor" clipPath="url(#lg-floorclip)">
      {lines.map((x) => (
        <line key={x} x1="1040" y1="560" x2={x} y2="900" />
      ))}
      {rows.map((y) => (
        <line key={y} x1="0" y1={y} x2="1600" y2={y} />
      ))}
    </g>
  );
}

function Temple() {
  return (
    <svg className="lg-temple" viewBox="0 0 1600 900" preserveAspectRatio="none">
      <defs>
        <clipPath id="lg-floorclip">
          <rect x="0" y="700" width="1600" height="200" />
        </clipPath>
        <linearGradient id="lg-col" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#081539" />
          <stop offset="0.38" stopColor="#2f66d4" />
          <stop offset="0.55" stopColor="#7fb6ff" />
          <stop offset="1" stopColor="#0a1a45" />
        </linearGradient>
        <linearGradient id="lg-door" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#0a1c4d" />
          <stop offset="0.7" stopColor="#2b62c9" stopOpacity="0.85" />
          <stop offset="1" stopColor="#9fd0ff" stopOpacity="0.95" />
        </linearGradient>
        <linearGradient id="lg-ped" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#4e8fe8" stopOpacity="0.55" />
          <stop offset="1" stopColor="#10286d" stopOpacity="0.85" />
        </linearGradient>
        <linearGradient id="lg-step" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#4a86e0" stopOpacity="0.8" />
          <stop offset="1" stopColor="#0b1c4f" stopOpacity="0.95" />
        </linearGradient>
        <linearGradient id="lg-pool" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#a9d6ff" stopOpacity="0.7" />
          <stop offset="1" stopColor="#4DA3FF" stopOpacity="0" />
        </linearGradient>
      </defs>

      {/* the lit doorway behind the columns */}
      <rect x="800" y="292" width="480" height="352" fill="url(#lg-door)" />
      <rect x="800" y="292" width="480" height="352" fill="none" className="lg-edge" />

      {/* light pooling on the floor */}
      <polygon
        className="lg-pool"
        points="900,644 1180,644 1480,900 600,900"
        fill="url(#lg-pool)"
      />

      <Floor />

      {/* steps */}
      {[0, 1, 2, 3].map((i) => (
        <g key={i}>
          <polygon
            points={`${690 - i * 34},${656 + i * 22} ${1390 + i * 34},${656 + i * 22} ${1390 + i * 34 + 8},${678 + i * 22} ${690 - i * 34 - 8},${678 + i * 22}`}
            fill="url(#lg-step)"
            className="lg-edge"
          />
        </g>
      ))}

      {/* pediment and entablature */}
      <polygon points="630,236 1450,236 1040,84" fill="url(#lg-ped)" className="lg-edge" />
      <polygon points="690,226 1390,226 1040,110" fill="none" className="lg-edge lg-edge--soft" />
      <circle cx="1040" cy="176" r="28" fill="none" className="lg-edge" />
      <circle cx="1040" cy="176" r="14" fill="none" className="lg-edge lg-edge--soft" />
      <rect
        x="650"
        y="236"
        width="780"
        height="22"
        fill="#163b92"
        fillOpacity="0.7"
        className="lg-edge"
      />
      <rect
        x="650"
        y="258"
        width="780"
        height="14"
        fill="#0b2263"
        fillOpacity="0.85"
        className="lg-edge"
      />
      {Array.from({ length: 40 }, (_, i) => (
        <rect key={i} x={662 + i * 19.5} y="262" width="9" height="8" className="lg-dentil" />
      ))}

      {/* columns */}
      {COLUMNS.map((cx) => (
        <g key={cx}>
          <rect x={cx - 40} y="272" width="80" height="12" fill="#1b4cb5" className="lg-edge" />
          <path d={`M${cx - 30} 284 h60 l-4 10 h-52 z`} fill="#17409c" className="lg-edge" />
          <path d={`M${cx - 25} 294 h50 l4 346 h-58 z`} fill="url(#lg-col)" className="lg-edge" />
          {[-14, -5, 5, 14].map((dx) => (
            <line key={dx} x1={cx + dx} y1="298" x2={cx + dx * 1.1} y2="636" className="lg-flute" />
          ))}
          <rect x={cx - 38} y="640" width="76" height="16" fill="#1b4cb5" className="lg-edge" />
        </g>
      ))}
    </svg>
  );
}

function Scales() {
  return (
    <svg className="lg-scales" viewBox="0 0 400 480">
      <defs>
        <linearGradient id="lg-gold" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="1" stopColor="#8fd0ff" />
        </linearGradient>
      </defs>
      <circle cx="200" cy="200" r="178" className="lg-ring" />
      <circle cx="200" cy="200" r="150" className="lg-ring lg-ring--dash" />
      <g className="lg-line">
        {/* pillar and base */}
        <line x1="200" y1="62" x2="200" y2="420" />
        <path d="M150 440 h100 l-12 -20 h-76 z" />
        <path d="M168 420 h64" />
        <circle cx="200" cy="50" r="12" />
        {/* the beam, with both pans hanging from it */}
        <g className="lg-beam">
          <line x1="60" y1="92" x2="340" y2="92" />
          <circle cx="60" cy="92" r="6" />
          <circle cx="340" cy="92" r="6" />
          <path d="M170 92 l30 -26 l30 26" />
          <g className="lg-pan lg-pan--l">
            <line x1="60" y1="92" x2="22" y2="262" />
            <line x1="60" y1="92" x2="98" y2="262" />
            <line x1="22" y1="262" x2="98" y2="262" />
            <path d="M16 262 Q60 312 104 262 Z" />
          </g>
          <g className="lg-pan lg-pan--r">
            <line x1="340" y1="92" x2="302" y2="262" />
            <line x1="340" y1="92" x2="378" y2="262" />
            <line x1="302" y1="262" x2="378" y2="262" />
            <path d="M296 262 Q340 312 384 262 Z" />
          </g>
        </g>
      </g>
    </svg>
  );
}

export function LegalArt({ run }: { run: boolean }) {
  return (
    <ArtFrame domain="legal" run={run} focus="-22%">
      <div className="art__bg" />
      <Rays className="a" />
      <Rays className="b" flip />
      <Drifting items={FAR} className="lg-text--far" />
      <Temple />
      {PAGES.map((p, i) => (
        <div
          key={i}
          className="lg-page"
          style={
            {
              left: `${p.x}%`,
              top: `${p.y}%`,
              width: `calc(var(--u) * ${p.w})`,
              '--r': `${p.r}deg`,
              '--d': `${p.d}s`,
              '--blur': `${p.blur}px`,
              '--a': p.a,
            } as CSSProperties
          }
        >
          <i />
          <i />
          <i />
          <i className="short" />
          <i />
          <i />
          <i className="short" />
        </div>
      ))}
      <Scales />
      <Drifting items={NEAR} className="lg-text--near" />
      <Particles run={run} color="170,210,255" count={48} rise={16} alpha={0.7} seed={5} />
    </ArtFrame>
  );
}
