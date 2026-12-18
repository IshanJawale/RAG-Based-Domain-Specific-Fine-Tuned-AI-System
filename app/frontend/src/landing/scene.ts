// GSAP helpers for the landing scenes. Everything animated is created inside gsap.matchMedia() for
// "no-preference", so with prefers-reduced-motion the scenes stay as plain, stacked, final-state markup.
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useLayoutEffect, useRef } from 'react';

gsap.registerPlugin(ScrollTrigger);

export { gsap, ScrollTrigger };

export const MOTION = '(prefers-reduced-motion: no-preference)';

/**
 * Runs `setup` once the scene is mounted, only when motion is allowed. Anything GSAP creates inside is
 * reverted on unmount or when the preference changes. `setup` may return a cleanup function.
 */
export function useScene<T extends HTMLElement = HTMLElement>(
  setup: (root: T, mm: gsap.Context) => void | (() => void),
) {
  const ref = useRef<T>(null);
  const setupRef = useRef(setup);
  useLayoutEffect(() => {
    setupRef.current = setup;
  });
  useLayoutEffect(() => {
    const root = ref.current;
    if (!root) return undefined;
    const mm = gsap.matchMedia();
    mm.add(MOTION, (context) => setupRef.current(root, context));
    return () => mm.revert();
  }, []);
  return ref;
}

/** Scroll to a scene by id (pinned scenes live inside pin-spacers, so use the trigger's own start). */
export function goToScene(id: string): void {
  const st = ScrollTrigger.getById(id);
  if (st) {
    window.scrollTo({ top: st.start, behavior: 'smooth' });
    return;
  }
  document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

/** Count a number up on an element's text. Returns the tween. */
export function countUp(
  el: HTMLElement,
  to: number,
  opts: {
    duration?: number;
    decimals?: number;
    format?: (n: number) => string;
    from?: number;
  } = {},
): gsap.core.Tween {
  const { duration = 1.6, decimals = 0, from = 0 } = opts;
  const format =
    opts.format ??
    ((n: number) =>
      n.toLocaleString('en-US', {
        minimumFractionDigits: decimals,
        maximumFractionDigits: decimals,
      }));
  const state = { v: from };
  el.textContent = format(from);
  return gsap.to(state, {
    v: to,
    duration,
    ease: 'power2.out',
    onUpdate: () => {
      el.textContent = format(state.v);
    },
    onComplete: () => {
      el.textContent = format(to);
    },
  });
}

export const clamp = (n: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, n));
