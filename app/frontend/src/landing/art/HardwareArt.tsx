import type { CSSProperties } from 'react';
import { ArtFrame, rng } from './common';
import { Particles } from './Particles';

/* ---- "Runs on this computer": a GPU die at the centre of a printed board, with current flowing in ---- */
const CX = 620;
const CY = 450;
const HALF = 170;
const PINS = 7;

interface Trace {
  d: string;
  pin: [number, number];
  /** a direction the path leaves the chip in */
  dir: 'n' | 'e' | 's' | 'w';
}

const TRACES: Trace[] = (() => {
  const r = rng(77);
  const out: Trace[] = [];
  const sides: Trace['dir'][] = ['n', 'e', 's', 'w'];
  for (const dir of sides) {
    for (let i = 0; i < PINS; i++) {
      const t = -HALF + 40 + (i * (HALF * 2 - 80)) / (PINS - 1);
      const jog = (r() < 0.5 ? -1 : 1) * (30 + r() * 70);
      const run1 = 50 + r() * 110;
      let pin: [number, number];
      let pts: [number, number][];
      if (dir === 'n') {
        pin = [CX + t, CY - HALF];
        pts = [
          pin,
          [pin[0], pin[1] - run1],
          [pin[0] + jog, pin[1] - run1 - Math.abs(jog)],
          [pin[0] + jog, -60],
        ];
      } else if (dir === 's') {
        pin = [CX + t, CY + HALF];
        pts = [
          pin,
          [pin[0], pin[1] + run1],
          [pin[0] + jog, pin[1] + run1 + Math.abs(jog)],
          [pin[0] + jog, 960],
        ];
      } else if (dir === 'w') {
        pin = [CX - HALF, CY + t];
        pts = [
          pin,
          [pin[0] - run1, pin[1]],
          [pin[0] - run1 - Math.abs(jog), pin[1] + jog],
          [-60, pin[1] + jog],
        ];
      } else {
        pin = [CX + HALF, CY + t];
        pts = [
          pin,
          [pin[0] + run1, pin[1]],
          [pin[0] + run1 + Math.abs(jog), pin[1] + jog],
          [1660, pin[1] + jog],
        ];
      }
      // drawn from the board edge toward the chip, so the pulses flow in
      const d = `M${[...pts]
        .reverse()
        .map(([x, y]) => `${x.toFixed(0)} ${y.toFixed(0)}`)
        .join('L')}`;
      out.push({ d, pin, dir });
    }
  }
  return out;
})();

export function HardwareArt({ run }: { run: boolean }) {
  return (
    <ArtFrame domain="hardware" run={run} focus="-4%">
      <div className="art__bg" />
      <svg className="hw-board" viewBox="0 0 1600 900" preserveAspectRatio="none">
        <defs>
          <pattern id="hw-dots" width="40" height="40" patternUnits="userSpaceOnUse">
            <circle cx="20" cy="20" r="1.6" className="hw-dot" />
          </pattern>
        </defs>
        <rect width="1600" height="900" fill="url(#hw-dots)" />
        {TRACES.map((t, i) => (
          <g key={i}>
            <path d={t.d} pathLength="1000" className="hw-trace" />
            <path
              d={t.d}
              pathLength="1000"
              className="hw-pulse"
              style={{
                animationDelay: `${-(i * 0.73) % 5}s`,
                animationDuration: `${3.4 + (i % 4) * 0.6}s`,
              }}
            />
            <circle cx={t.pin[0]} cy={t.pin[1]} r="5" className="hw-pin" />
          </g>
        ))}
        <rect
          x={CX - HALF - 30}
          y={CY - HALF - 30}
          width={HALF * 2 + 60}
          height={HALF * 2 + 60}
          className="hw-socket"
        />
        <rect
          x={CX - HALF}
          y={CY - HALF}
          width={HALF * 2}
          height={HALF * 2}
          rx="10"
          className="hw-chip"
        />
        <rect
          x={CX - HALF + 38}
          y={CY - HALF + 38}
          width={HALF * 2 - 76}
          height={HALF * 2 - 76}
          rx="6"
          className="hw-die"
        />
        {Array.from({ length: 6 }, (_, i) =>
          Array.from({ length: 6 }, (_, j) => (
            <rect
              key={`${i}-${j}`}
              x={CX - 96 + i * 34}
              y={CY - 96 + j * 34}
              width="24"
              height="24"
              rx="3"
              className="hw-core"
              style={{ animationDelay: `${-((i * 7 + j * 3) % 11) * 0.45}s` }}
            />
          )),
        )}
        <text x={CX} y={CY + HALF + 56} textAnchor="middle" className="hw-label">
          8 GB · ON THIS MACHINE
        </text>
      </svg>
      {[0, 1, 2].map((i) => (
        <i
          key={i}
          className="hw-ring"
          style={
            {
              left: `calc(var(--u) * ${CX - 150})`,
              top: `calc(var(--u) * ${CY - 150})`,
              width: 'calc(var(--u) * 300)',
              height: 'calc(var(--u) * 300)',
              '--d': `${-i * 2}s`,
            } as CSSProperties
          }
        />
      ))}
      <Particles run={run} color="143,208,255" count={36} rise={26} alpha={0.55} seed={31} />
    </ArtFrame>
  );
}
