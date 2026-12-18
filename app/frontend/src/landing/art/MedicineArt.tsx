import type { CSSProperties } from 'react';
import { ArtFrame, glowSprite, rng, useCanvas } from './common';
import { Particles } from './Particles';

/* ---- the double helix: two strands of glowing dots joined by rungs, turning about a tilted axis ---- */
const TEAL = '45,212,191';
const CORAL = '255,120,135';
let tealDot: HTMLCanvasElement | null = null;
let coralDot: HTMLCanvasElement | null = null;

function Helix({ run }: { run: boolean }) {
  const ref = useCanvas(
    run,
    (ctx, w, h, t) => {
      tealDot ??= glowSprite(TEAL);
      coralDot ??= glowSprite(CORAL);
      ctx.clearRect(0, 0, w, h);
      const ax = w * 0.9;
      const ay = -h * 0.12;
      const bx = w * 0.56;
      const by = h * 1.12;
      const dx = bx - ax;
      const dy = by - ay;
      const len = Math.hypot(dx, dy);
      const nx = dy / len; // unit normal of the axis
      const ny = -dx / len;
      const radius = w * 0.075;
      const turns = 2.6;
      const pairs = 38;
      const spin = t * 0.55;
      const unit = Math.min(w, h * 1.7) / 1000;

      type Dot = { x: number; y: number; z: number; coral: boolean };
      const dots: Dot[] = [];
      ctx.lineCap = 'round';

      // backbones, as smooth strokes
      for (const phase of [0, Math.PI]) {
        ctx.beginPath();
        for (let i = 0; i <= 140; i++) {
          const s = i / 140;
          const th = s * turns * Math.PI * 2 + spin + phase;
          const px = ax + dx * s + nx * Math.sin(th) * radius;
          const py = ay + dy * s + ny * Math.sin(th) * radius;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.strokeStyle = phase === 0 ? `rgba(${TEAL},0.4)` : `rgba(${CORAL},0.34)`;
        ctx.lineWidth = 1.4 * unit;
        ctx.stroke();
      }

      for (let i = 0; i < pairs; i++) {
        const s = (i + 0.5) / pairs;
        const th = s * turns * Math.PI * 2 + spin;
        const sa = Math.sin(th);
        const sb = -sa;
        const ca = Math.cos(th);
        const pcx = ax + dx * s;
        const pcy = ay + dy * s;
        const a: Dot = {
          x: pcx + nx * sa * radius,
          y: pcy + ny * sa * radius,
          z: ca,
          coral: false,
        };
        const b: Dot = {
          x: pcx + nx * sb * radius,
          y: pcy + ny * sb * radius,
          z: -ca,
          coral: true,
        };
        // rung: two halves, one colour per strand, faint when it is at the back
        const depth = 0.45 + 0.55 * Math.abs(ca);
        const mx = (a.x + b.x) / 2;
        const my = (a.y + b.y) / 2;
        ctx.lineWidth = 1.5 * unit;
        ctx.strokeStyle = `rgba(${TEAL},${(0.32 * depth).toFixed(3)})`;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(mx, my);
        ctx.stroke();
        ctx.strokeStyle = `rgba(${CORAL},${(0.3 * depth).toFixed(3)})`;
        ctx.beginPath();
        ctx.moveTo(mx, my);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
        dots.push(a, b);
      }

      dots.sort((p, q) => p.z - q.z);
      for (const d of dots) {
        const k = (d.z + 1) / 2;
        const size = (10 + 17 * k) * unit * 1.5;
        ctx.globalAlpha = 0.5 + 0.5 * ((d.z + 1) / 2);
        const img = d.coral ? coralDot : tealDot;
        if (img) ctx.drawImage(img, d.x - size / 2, d.y - size / 2, size, size);
      }
      ctx.globalAlpha = 1;
    },
    2.6,
  );
  return <canvas ref={ref} className="art__canvas" />;
}

/* ---- one honeycomb sheet, drifting by exactly one period so it loops without a seam ---- */
const HEX_R = 34;
function hexPath(): string {
  const parts: string[] = [];
  const h = Math.sqrt(3) * HEX_R;
  for (let col = -1; col < 36; col++) {
    for (let row = -1; row < 18; row++) {
      const cx = col * HEX_R * 1.5;
      const cy = row * h + (col % 2 ? h / 2 : 0);
      const pts = Array.from({ length: 6 }, (_, k) => {
        const a = (Math.PI / 3) * k;
        return `${(cx + HEX_R * Math.cos(a)).toFixed(1)} ${(cy + HEX_R * Math.sin(a)).toFixed(1)}`;
      });
      parts.push(`M${pts.join('L')}Z`);
    }
  }
  return parts.join('');
}
const HEXES = hexPath();

/* ---- the ECG trace: four beats across the picture ---- */
function ecgPath(): string {
  const base = 740;
  const pts: [number, number][] = [[0, base]];
  for (let k = 0; k < 4; k++) {
    const o = k * 400;
    pts.push(
      [o + 40, base],
      [o + 70, base - 22],
      [o + 100, base],
      [o + 140, base],
      [o + 152, base + 16],
      [o + 170, base - 168],
      [o + 188, base + 52],
      [o + 202, base],
      [o + 250, base],
      [o + 285, base - 42],
      [o + 320, base],
      [o + 400, base],
    );
  }
  return `M${pts.map(([x, y]) => `${x} ${y}`).join('L')}`;
}
const ECG = ecgPath();

interface CellSpec {
  x: number;
  y: number;
  s: number;
  blur: number;
  dur: number;
  delay: number;
  kind: 'rbc' | 'wbc' | 'bubble';
}

const CELLS: CellSpec[] = (() => {
  const r = rng(21);
  const out: CellSpec[] = [];
  const kinds: CellSpec['kind'][] = ['rbc', 'bubble', 'rbc', 'wbc', 'bubble', 'rbc'];
  for (let i = 0; i < 18; i++) {
    const near = i % 6 === 0;
    const far = i % 3 === 1;
    out.push({
      x: 2 + r() * 94,
      y: 4 + r() * 88,
      s: near ? 150 + r() * 80 : far ? 40 + r() * 40 : 70 + r() * 70,
      blur: near ? 7 : far ? 3 : 0,
      dur: 16 + r() * 22,
      delay: -r() * 30,
      kind: kinds[i % kinds.length] ?? 'rbc',
    });
  }
  return out;
})();

/** A benzene-like ring with side groups: balls and sticks. */
function Molecule({ className }: { className: string }) {
  const ring = Array.from({ length: 6 }, (_, k) => {
    const a = (Math.PI / 3) * k - Math.PI / 6;
    return [100 + 46 * Math.cos(a), 100 + 46 * Math.sin(a)] as const;
  });
  const arms: [number, number, number, number, number][] = [
    [ring[0]![0], ring[0]![1], 154, 90, 9],
    [ring[2]![0], ring[2]![1], 90, 170, 11],
    [ring[4]![0], ring[4]![1], 40, 56, 8],
  ];
  return (
    <svg className={`md-mol ${className}`} viewBox="0 0 200 200">
      <g className="md-mol__bond">
        {ring.map(([x, y], i) => {
          const n = ring[(i + 1) % 6]!;
          return <line key={i} x1={x} y1={y} x2={n[0]} y2={n[1]} />;
        })}
        {arms.map(([x, y, x2, y2], i) => (
          <line key={i} x1={x} y1={y} x2={x2} y2={y2} />
        ))}
      </g>
      {ring.map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r="7" className="md-mol__atom" />
      ))}
      {arms.map(([, , x2, y2, r], i) => (
        <circle
          key={i}
          cx={x2}
          cy={y2}
          r={r}
          className={i === 1 ? 'md-mol__atom md-mol__atom--hot' : 'md-mol__atom md-mol__atom--b'}
        />
      ))}
    </svg>
  );
}

export function MedicineArt({ run }: { run: boolean }) {
  return (
    <ArtFrame domain="medicine" run={run} focus="-26%">
      <div className="art__bg" />
      <svg className="md-hex" viewBox="0 0 1600 900" preserveAspectRatio="none">
        <path d={HEXES} />
      </svg>
      <div className="md-beat" />
      {CELLS.map((c, i) => (
        <div
          key={i}
          className={`md-cell md-cell--${c.kind}`}
          style={
            {
              left: `${c.x}%`,
              top: `${c.y}%`,
              width: `calc(var(--u) * ${c.s})`,
              '--blur': `${c.blur}px`,
              '--dur': `${c.dur}s`,
              '--delay': `${c.delay}s`,
            } as CSSProperties
          }
        />
      ))}
      <Molecule className="md-mol--a" />
      <Molecule className="md-mol--b" />
      <Molecule className="md-mol--c" />
      <Helix run={run} />
      <svg className="md-ecg" viewBox="0 0 1600 900" preserveAspectRatio="none">
        <path d={ECG} className="md-ecg__line" pathLength="1000" />
        <path d={ECG} className="md-ecg__halo" pathLength="1000" />
        <path d={ECG} className="md-ecg__head" pathLength="1000" />
      </svg>
      <Particles run={run} color="150,255,235" count={40} rise={20} alpha={0.55} seed={9} />
    </ArtFrame>
  );
}
