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

/**
 * Scroll to a scene by id. Pinned scenes live inside pin-spacers, so use the trigger's own start when there
 * is one. Keyboard users land with focus on the scene, and the address bar gets the matching #hash.
 */
export function goToScene(id: string, behavior?: ScrollBehavior): void {
  const st = ScrollTrigger.getById(id);
  const el = document.getElementById(id);
  const top = st ? st.start : el ? el.getBoundingClientRect().top + window.scrollY : 0;
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  window.scrollTo({ top, behavior: behavior ?? (reduced ? 'auto' : 'smooth') });
  if (el) {
    if (!el.hasAttribute('tabindex')) el.tabIndex = -1;
    el.focus({ preventScroll: true });
    history.replaceState(history.state, '', `#${id}`);
  }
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
