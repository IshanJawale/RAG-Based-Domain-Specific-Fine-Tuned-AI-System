// Shared pieces of the domain artworks. Every artwork is drawn in code (SVG, CSS and a little canvas): nothing
// is downloaded, so it works offline, has no licence strings and passes the strict CSP.
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { usePrefersReducedMotion } from '../../lib/hooks';

export type DomainKey = 'legal' | 'medicine' | 'engineering' | 'finance';
/** the four domains plus the backdrop of the "runs on this computer" scene */
export type ArtKey = DomainKey | 'hardware';

/** A small seeded random generator: the artworks are the same on every load. */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** True while the element is (nearly) on screen: animations and canvas loops wait for it. */
export function useInView<T extends Element>(
  rootMargin = '120px',
): [React.RefObject<T | null>, boolean] {
  const ref = useRef<T>(null);
  const [inView, setInView] = useState(() => typeof IntersectionObserver === 'undefined');
  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    if (typeof IntersectionObserver === 'undefined') return undefined;
    const io = new IntersectionObserver(([entry]) => setInView(Boolean(entry?.isIntersecting)), {
      rootMargin,
    });
    io.observe(el);
    return () => io.disconnect();
  }, [rootMargin]);
  return [ref, inView];
}

interface ArtProps {
  domain: ArtKey;
  /** false pauses every animation (offscreen scenes and hidden hero layers) */
  run: boolean;
  /** how far to shift the picture on portrait screens so its focus stays in view */
  focus?: string;
  children: ReactNode;
}

/**
 * The frame of an artwork: a 16:9 stage that always covers its parent (like background-size: cover), so the
 * layers inside can be placed in percentages of one composition.
 */
export function ArtFrame({ domain, run, focus = '0%', children }: ArtProps) {
  return (
    <div
      className={`art art--${domain}`}
      data-run={run}
      aria-hidden="true"
      style={{ '--focus': focus } as CSSProperties}
    >
      <div className="art__stage">{children}</div>
      <div className="art__vignette" />
    </div>
  );
}

/**
 * Draws a canvas with requestAnimationFrame while `run` is true; with reduced motion (or while paused) it
 * keeps the last frame, and with reduced motion it draws one good still frame.
 */
export function useCanvas(
  run: boolean,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number, t: number) => void,
  stillAt = 3,
): React.RefObject<HTMLCanvasElement | null> {
  const ref = useRef<HTMLCanvasElement>(null);
  const reduced = usePrefersReducedMotion();
  const drawRef = useRef(draw);
  useEffect(() => {
    drawRef.current = draw;
  });
  const size = useRef({ w: 0, h: 0, dpr: 1 });

  // keep the bitmap the size of the element
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return undefined;
    const fit = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      const w = Math.max(1, Math.round(canvas.clientWidth));
      const h = Math.max(1, Math.round(canvas.clientHeight));
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      size.current = { w, h, dpr };
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        drawRef.current(ctx, w, h, stillAt);
      }
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(canvas);
    return () => ro.disconnect();
  }, [stillAt]);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas || !run || reduced) return undefined;
    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;
    let raf = 0;
    const t0 = performance.now() - stillAt * 1000;
    const frame = (now: number) => {
      const { w, h, dpr } = size.current;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      drawRef.current(ctx, w, h, (now - t0) / 1000);
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [run, reduced, stillAt]);

  return ref;
}

/** A pre-rendered soft glow, drawn many times instead of building a gradient per dot per frame. */
export function glowSprite(rgb: string, size = 64): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const g = c.getContext('2d');
  if (g) {
    const grad = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    grad.addColorStop(0, `rgba(${rgb},1)`);
    grad.addColorStop(0.25, `rgba(${rgb},0.55)`);
    grad.addColorStop(1, `rgba(${rgb},0)`);
    g.fillStyle = grad;
    g.fillRect(0, 0, size, size);
  }
  return c;
}
