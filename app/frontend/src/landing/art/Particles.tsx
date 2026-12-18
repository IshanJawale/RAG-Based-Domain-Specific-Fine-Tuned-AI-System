import { useMemo } from 'react';
import { glowSprite, rng, useCanvas } from './common';

interface Props {
  run: boolean;
  /** "r,g,b" */
  color: string;
  count?: number;
  /** pixels per second, upwards (negative falls) */
  rise?: number;
  size?: [number, number];
  alpha?: number;
  seed?: number;
}

const SIZE: [number, number] = [6, 22];
const sprites = new Map<string, HTMLCanvasElement>();
function sprite(rgb: string): HTMLCanvasElement {
  let s = sprites.get(rgb);
  if (!s) {
    s = glowSprite(rgb);
    sprites.set(rgb, s);
  }
  return s;
}

/** A soft field of drifting light motes (dust in the courtroom, droplets, sparks, market noise). */
export function Particles({
  run,
  color,
  count = 46,
  rise = 14,
  size = SIZE,
  alpha = 0.6,
  seed = 7,
}: Props) {
  const dots = useMemo(() => {
    const r = rng(seed);
    return Array.from({ length: count }, () => ({
      x: r(),
      y: r(),
      s: size[0] + r() * (size[1] - size[0]),
      v: 0.4 + r() * 0.9,
      ph: r() * 6.283,
      sw: 6 + r() * 22,
      a: 0.25 + r() * 0.75,
    }));
  }, [count, seed, size]);

  const ref = useCanvas(run, (ctx, w, h, t) => {
    ctx.clearRect(0, 0, w, h);
    const img = sprite(color);
    for (const d of dots) {
      const travel = h + 80;
      const y = (((d.y * travel - t * rise * d.v) % travel) + travel) % travel;
      const x = d.x * w + Math.sin(t * 0.4 * d.v + d.ph) * d.sw;
      const tw = 0.65 + 0.35 * Math.sin(t * 1.3 * d.v + d.ph);
      ctx.globalAlpha = alpha * d.a * tw;
      ctx.drawImage(img, x - d.s, y - 40 - d.s, d.s * 2, d.s * 2);
    }
    ctx.globalAlpha = 1;
  });

  return <canvas ref={ref} className="art__canvas" />;
}
