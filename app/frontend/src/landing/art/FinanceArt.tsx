import type { CSSProperties } from 'react';
import { ArtFrame, rng } from './common';
import { Particles } from './Particles';

/* ---- one random walk with an upward drift, shared by the candles, the line and the volume bars ---- */
interface Candle {
  x: number;
  o: number;
  c: number;
  h: number;
  l: number;
  v: number;
}

const CHART = { x0: 120, x1: 1500, top: 170, bottom: 690 };

const CANDLES: Candle[] = (() => {
  const r = rng(42);
  const n = 46;
  const raw: { o: number; c: number; h: number; l: number; v: number }[] = [];
  let p = 0.12;
  for (let i = 0; i < n; i++) {
    const o = p;
    const c = o + 0.0165 + (r() - 0.46) * 0.075;
    const h = Math.max(o, c) + r() * 0.03;
    const l = Math.min(o, c) - r() * 0.03;
    raw.push({ o, c, h, l, v: 0.25 + r() * 0.75 });
    p = c;
  }
  const lo = Math.min(...raw.map((k) => k.l));
  const hi = Math.max(...raw.map((k) => k.h));
  const y = (v: number) => CHART.bottom - ((v - lo) / (hi - lo)) * (CHART.bottom - CHART.top - 40);
  const step = (CHART.x1 - CHART.x0) / n;
  return raw.map((k, i) => ({
    x: CHART.x0 + step * (i + 0.5),
    o: y(k.o),
    c: y(k.c),
    h: y(k.h),
    l: y(k.l),
    v: k.v,
  }));
})();

const LINE = (() => {
  // a slower moving average of the closes
  const pts = CANDLES.map((c, i) => {
    const win = CANDLES.slice(Math.max(0, i - 5), i + 1);
    return [c.x, win.reduce((a, b) => a + (b.o + b.c) / 2, 0) / win.length] as const;
  });
  return pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join('');
})();

const LAST = CANDLES[CANDLES.length - 1];
const GRID = [0, 1, 2, 3, 4, 5, 6].map((i) => CHART.top + 20 + i * 85);
const PRICES = ['1,320', '1,280', '1,240', '1,200', '1,160', '1,120', '1,080'];

const TAPE = [
  ['SEBI LODR', '+'],
  ['RBI REPO', '-'],
  ['IND AS 115', '+'],
  ['GST', '+'],
  ['FEMA', '-'],
  ['NIFTY', '+'],
  ['SENSEX', '+'],
  ['BASEL III', '+'],
  ['KYC', '-'],
  ['IBC', '+'],
] as const;

const BARS = [18, 26, 22, 34, 30, 44, 40, 58, 52, 70, 66, 84, 92, 104];

function Tape() {
  const items = [...TAPE, ...TAPE];
  return (
    <div className="fi-tape">
      <div className="fi-tape__belt">
        {[0, 1].map((k) => (
          <span key={k} className="fi-tape__run">
            {items.map(([name, dir], i) => (
              <span key={i} className="fi-tape__item">
                <b>{name}</b>
                <em data-dir={dir}>{dir === '+' ? '\u25B2' : '\u25BC'}</em>
                <i>{'\u20B9'}</i>
              </span>
            ))}
          </span>
        ))}
      </div>
    </div>
  );
}

export function FinanceArt({ run }: { run: boolean }) {
  return (
    <ArtFrame domain="finance" run={run} focus="-22%">
      <div className="art__bg" />
      {['\u20B9', '\u20B9', '\u20B9'].map((g, i) => (
        <span
          key={i}
          className={`fi-glyph fi-glyph--${i}`}
          style={{ fontSize: `calc(var(--u) * ${[300, 180, 120][i]})` } as CSSProperties}
        >
          {g}
        </span>
      ))}
      <svg className="fi-axes" viewBox="0 0 1600 900" preserveAspectRatio="none">
        {GRID.map((y, i) => (
          <g key={y}>
            <line x1={CHART.x0 - 40} y1={y} x2="1540" y2={y} className="fi-grid" />
            <text x="1548" y={y + 4} className="fi-axis">
              {'\u20B9'} {PRICES[i]}
            </text>
          </g>
        ))}
        {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
          <line
            key={i}
            x1={CHART.x0 + i * 190}
            y1={CHART.top}
            x2={CHART.x0 + i * 190}
            y2={CHART.bottom + 8}
            className="fi-grid fi-grid--v"
          />
        ))}
      </svg>
      <svg className="fi-chart" viewBox="0 0 1600 900" preserveAspectRatio="none">
        <defs>
          <linearGradient id="fi-area" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#34D399" stopOpacity="0.38" />
            <stop offset="1" stopColor="#34D399" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path
          d={`${LINE}L${LAST?.x ?? 0} ${CHART.bottom}L${CANDLES[0]?.x ?? 0} ${CHART.bottom}Z`}
          fill="url(#fi-area)"
        />
        <path d={LINE} className="fi-line" />
        {CANDLES.map((k, i) => {
          const up = k.c <= k.o; // y grows downward
          return (
            <g key={i} className={up ? 'fi-up' : 'fi-down'}>
              <line x1={k.x} x2={k.x} y1={k.h} y2={k.l} className="fi-wick" />
              <rect
                x={k.x - 9}
                y={Math.min(k.o, k.c)}
                width="18"
                height={Math.max(4, Math.abs(k.c - k.o))}
                className="fi-body"
              />
              <rect
                x={k.x - 9}
                y={CHART.bottom + 30 - k.v * 46}
                width="18"
                height={k.v * 46}
                className="fi-vol"
              />
            </g>
          );
        })}
        <line x1={CHART.x0} x2="1540" y1={LAST?.c ?? 0} y2={LAST?.c ?? 0} className="fi-last" />
        <rect x="1500" y={(LAST?.c ?? 0) - 13} width="86" height="26" rx="3" className="fi-tag" />
        <text x="1543" y={(LAST?.c ?? 0) + 5} textAnchor="middle" className="fi-tagtext">
          {'\u20B9'} 1,317
        </text>
      </svg>
      <div className="fi-front" />
      <div className="fi-bars">
        {BARS.map((h, i) => (
          <i
            key={i}
            style={
              {
                height: `calc(var(--u) * ${h})`,
                '--i': i,
              } as CSSProperties
            }
          />
        ))}
      </div>
      <Tape />
      <Particles run={run} color="110,240,180" count={52} rise={22} alpha={0.55} seed={17} />
    </ArtFrame>
  );
}
