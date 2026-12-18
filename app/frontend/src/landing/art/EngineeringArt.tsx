import type { CSSProperties } from 'react';
import { ArtFrame } from './common';
import { Particles } from './Particles';

/* ---- gears: real involute-ish teeth, meshed so the teeth interleave while they turn ---- */
const MODULE = 16;

function gearOutline(teeth: number, rp: number): string {
  const ro = rp + MODULE * 0.9;
  const rr = rp - MODULE * 1.05;
  const p = (Math.PI * 2) / teeth;
  const pt = (r: number, a: number) =>
    `${(r * Math.cos(a)).toFixed(2)} ${(r * Math.sin(a)).toFixed(2)}`;
  let d = '';
  for (let i = 0; i < teeth; i++) {
    const c = i * p;
    d += i === 0 ? `M${pt(rr, c - 0.3 * p)}` : `A${rr} ${rr} 0 0 1 ${pt(rr, c - 0.3 * p)}`;
    d += `L${pt(ro, c - 0.15 * p)}L${pt(ro, c + 0.15 * p)}L${pt(rr, c + 0.3 * p)}`;
  }
  return `${d}A${rr} ${rr} 0 0 1 ${pt(rr, -0.3 * p)}Z`;
}

interface GearSpec {
  id: string;
  teeth: number;
  x: number;
  y: number;
  /** seconds per revolution; the sign is the direction */
  period: number;
  rotation: number;
}

const rp = (teeth: number) => (teeth * MODULE) / 2;
const deg = (rad: number) => (rad * 180) / Math.PI;
const mod = (a: number, b: number) => ((a % b) + b) % b;

/** Place `teeth` at `distance` from `from` in direction `dir` (degrees), phased to mesh with it. */
function mesh(from: GearSpec, id: string, teeth: number, dir: number): GearSpec {
  const dist = rp(from.teeth) + rp(teeth);
  const a = (dir * Math.PI) / 180;
  const p1 = 360 / from.teeth;
  const p2 = 360 / teeth;
  const delta1 = mod(dir - from.rotation, p1);
  const rotation = mod(dir + 180 + (delta1 * p2) / p1 - p2 / 2, p2);
  return {
    id,
    teeth,
    x: from.x + dist * Math.cos(a),
    y: from.y + dist * Math.sin(a),
    period: -from.period * (teeth / from.teeth),
    rotation,
  };
}

const GEAR_A: GearSpec = { id: 'a', teeth: 24, x: 1236, y: 318, period: 54, rotation: 0 };
const GEAR_B = mesh(GEAR_A, 'b', 14, deg(Math.atan2(0.6, -0.8)));
const GEAR_C = mesh(GEAR_A, 'c', 18, deg(Math.atan2(0.968, 0.25)));
const GEAR_D = mesh(GEAR_B, 'd', 10, deg(Math.atan2(0.39, -0.92)));
const GEARS = [GEAR_A, GEAR_B, GEAR_C, GEAR_D];

function Gear({ g }: { g: GearSpec }) {
  const pitch = rp(g.teeth);
  const ro = pitch + MODULE * 0.9;
  const rr = pitch - MODULE * 1.05;
  const half = ro + 6;
  const spokes = Math.max(4, Math.round(g.teeth / 4));
  const dir = g.period < 0 ? -1 : 1;
  const style = {
    left: `calc(var(--u) * ${(g.x - half).toFixed(1)})`,
    top: `calc(var(--u) * ${(g.y - half).toFixed(1)})`,
    width: `calc(var(--u) * ${half * 2})`,
    height: `calc(var(--u) * ${half * 2})`,
    '--r0': `${g.rotation.toFixed(2)}deg`,
    '--r1': `${(g.rotation + dir * 360).toFixed(2)}deg`,
    '--spin': `${Math.abs(g.period)}s`,
  } as CSSProperties;
  return (
    <svg className="en-gear" viewBox={`${-half} ${-half} ${half * 2} ${half * 2}`} style={style}>
      <path d={gearOutline(g.teeth, pitch)} className="en-gear__body" />
      <circle r={rr * 0.8} className="en-gear__ring" />
      <circle r={rr * 0.62} className="en-gear__ring en-gear__ring--thin" />
      {Array.from({ length: spokes }, (_, i) => (
        <line
          key={i}
          x1="0"
          y1="0"
          x2={rr * 0.8}
          y2="0"
          className="en-gear__spoke"
          transform={`rotate(${(360 / spokes) * i})`}
        />
      ))}
      {Array.from({ length: spokes }, (_, i) => {
        const a = ((Math.PI * 2) / spokes) * (i + 0.5);
        return (
          <circle
            key={i}
            cx={Math.cos(a) * rr * 0.7}
            cy={Math.sin(a) * rr * 0.7}
            r={Math.max(3, rr * 0.06)}
            className="en-gear__bolt"
          />
        );
      })}
      <circle r={rr * 0.24} className="en-gear__hub" />
      <circle r={rr * 0.09} className="en-gear__bolt" />
    </svg>
  );
}

/* ---- the truss bridge, drawn line by line ---- */
interface Seg {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  d: number;
  kind?: 'dim' | 'thick';
}

const TOP = 556;
const DECK = 700;
const X0 = 70;
const PANEL = 146;
const nodeX = (i: number) => X0 + i * PANEL;

const TRUSS: Seg[] = (() => {
  const s: Seg[] = [];
  let d = 0;
  const add = (x1: number, y1: number, x2: number, y2: number, step = 0.1, kind?: Seg['kind']) => {
    s.push({ x1, y1, x2, y2, d, kind });
    d += step;
  };
  add(nodeX(0), DECK, nodeX(10), DECK, 1.2, 'thick'); // bottom chord
  add(nodeX(0), DECK, nodeX(1), TOP, 0.1);
  for (let i = 1; i <= 5; i++) {
    add(nodeX(i), DECK, nodeX(i), TOP);
    add(nodeX(i), TOP, nodeX(i + 1), TOP, 0.1, 'thick');
    if (i < 5) add(nodeX(i), TOP, nodeX(i + 1), DECK);
  }
  add(nodeX(10), DECK, nodeX(9), TOP, 0.1);
  for (let i = 9; i >= 6; i--) {
    add(nodeX(i), DECK, nodeX(i), TOP);
    add(nodeX(i), TOP, nodeX(i - 1), TOP, 0.1, 'thick');
    add(nodeX(i), TOP, nodeX(i - 1), DECK);
  }
  // road deck, piers and the two dimension lines
  add(nodeX(0) - 40, DECK + 14, nodeX(10) + 40, DECK + 14, 0.6, 'thick');
  add(nodeX(0), DECK + 14, nodeX(0) - 26, 900, 0.2);
  add(nodeX(0) + 56, DECK + 14, nodeX(0) + 80, 900, 0.1);
  add(nodeX(10), DECK + 14, nodeX(10) + 26, 900, 0.2);
  add(nodeX(10) - 56, DECK + 14, nodeX(10) - 80, 900, 0.1);
  add(nodeX(0), 792, nodeX(10), 792, 0.5, 'dim');
  add(nodeX(0), 780, nodeX(0), 804, 0.1, 'dim');
  add(nodeX(10), 780, nodeX(10), 804, 0.1, 'dim');
  add(30, TOP, 30, DECK, 0.4, 'dim');
  add(18, TOP, 42, TOP, 0.1, 'dim');
  add(18, DECK, 42, DECK, 0.1, 'dim');
  return s;
})();

function Bridge() {
  return (
    <svg className="en-bridge" viewBox="0 0 1600 900" preserveAspectRatio="none">
      {TRUSS.map((s, i) => (
        <line
          key={i}
          x1={s.x1}
          y1={s.y1}
          x2={s.x2}
          y2={s.y2}
          pathLength="1"
          className={`en-draw en-draw--${s.kind ?? 'line'}`}
          style={{ animationDelay: `${s.d.toFixed(2)}s` }}
        />
      ))}
      {Array.from({ length: 11 }, (_, i) => (
        <circle
          key={i}
          cx={nodeX(i)}
          cy={DECK}
          r="5"
          className="en-node"
          style={{ animationDelay: `${(0.5 + i * 0.28).toFixed(2)}s` }}
        />
      ))}
      <text x={nodeX(5)} y="780" textAnchor="middle" className="en-dimtext en-fade">
        L = 73.0 m
      </text>
      <text
        x="52"
        y="640"
        className="en-dimtext en-fade"
        transform="rotate(-90 52 640)"
        textAnchor="middle"
      >
        H = 7.2 m
      </text>
    </svg>
  );
}

/* ---- a printed circuit: traces with pulses of current ---- */
const TRACES = [
  'M300 210 H210 V150 H120',
  'M300 232 H180 V250 H96 V330',
  'M300 254 H240 V310 H150 V392',
  'M300 276 H260 V350 H320 V420',
  'M400 190 V120 H520 V90 H610',
  'M424 190 V150 H640 V190 H700',
  'M448 190 V70 H560',
  'M472 276 V340 H560 V400 H680',
  'M472 254 H540 V300 H700',
];

function Circuit() {
  return (
    <svg className="en-circuit" viewBox="0 0 1600 900" preserveAspectRatio="none">
      <rect x="300" y="190" width="172" height="104" className="en-chip" />
      <rect x="318" y="208" width="136" height="68" className="en-chip en-chip--inner" />
      <text x="386" y="250" textAnchor="middle" className="en-chiptext">
        SEVA-E1
      </text>
      {TRACES.map((d, i) => (
        <g key={i}>
          <path d={d} pathLength="1000" className="en-trace" />
          <path
            d={d}
            pathLength="1000"
            className="en-pulse"
            style={{ animationDelay: `${-i * 0.9}s`, animationDuration: `${3.6 + (i % 3) * 0.8}s` }}
          />
        </g>
      ))}
      {[
        [120, 150],
        [96, 330],
        [150, 392],
        [320, 420],
        [610, 90],
        [700, 190],
        [560, 70],
        [680, 400],
        [700, 300],
      ].map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r="6" className="en-pad" />
      ))}
    </svg>
  );
}

export function EngineeringArt({ run }: { run: boolean }) {
  return (
    <ArtFrame domain="engineering" run={run} focus="-20%">
      <div className="art__bg" />
      <svg className="en-grid" viewBox="0 0 1800 1000" preserveAspectRatio="none">
        <defs>
          <pattern id="en-minor" width="25" height="25" patternUnits="userSpaceOnUse">
            <path d="M25 0H0V25" className="en-grid__minor" />
          </pattern>
          <pattern id="en-major" width="125" height="125" patternUnits="userSpaceOnUse">
            <rect width="125" height="125" fill="url(#en-minor)" />
            <path d="M125 0H0V125" className="en-grid__major" />
          </pattern>
        </defs>
        <rect width="1800" height="1000" fill="url(#en-major)" />
      </svg>
      <svg
        className="en-dial"
        viewBox="-350 -350 700 700"
        style={
          {
            left: `calc(var(--u) * ${GEAR_A.x - 350})`,
            top: `calc(var(--u) * ${GEAR_A.y - 350})`,
            width: 'calc(var(--u) * 700)',
            height: 'calc(var(--u) * 700)',
          } as CSSProperties
        }
      >
        <circle r="338" className="en-dial__ring" />
        <circle r="300" className="en-dial__ring en-dial__ring--dash" />
        {Array.from({ length: 72 }, (_, i) => (
          <line
            key={i}
            x1="0"
            y1={i % 6 === 0 ? -318 : -326}
            x2="0"
            y2="-338"
            className="en-dial__tick"
            transform={`rotate(${i * 5})`}
          />
        ))}
      </svg>
      <Circuit />
      {GEARS.map((g) => (
        <Gear key={g.id} g={g} />
      ))}
      <Bridge />
      <Particles
        run={run}
        color="255,190,80"
        count={36}
        rise={46}
        size={[5, 16]}
        alpha={0.75}
        seed={13}
      />
    </ArtFrame>
  );
}
