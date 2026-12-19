import { useEffect, useRef, useState } from 'react';
import { remainingMs } from '../state/gameModel';
import type { Game } from '../storage/types';

/** True while the viewport matches a media query (updates live). */
export function useMedia(query: string): boolean {
  const [on, setOn] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const mq = window.matchMedia(query);
    const update = () => setOn(mq.matches);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, [query]);
  return on;
}

export function useNow(ms = 1000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(id);
  }, [ms]);
  return now;
}

/** Remaining time of a time-limited game, or null in target mode. */
export function useRemaining(game: Game | undefined): number | null {
  const now = useNow(500);
  return game ? remainingMs(game, now) : null;
}

const reducedMotion = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * Counts a number up (or down) from `from` to `to` over `ms`, once per change of `to`.
 * Shows the final value at once under reduced motion.
 */
export function useCountUp(to: number, from: number, ms = 700): number {
  const [anim, setAnim] = useState<{ to: number; value: number } | null>(null);
  const raf = useRef(0);
  const still = reducedMotion() || from === to;
  useEffect(() => {
    if (still) return;
    const start = performance.now();
    const step = (t: number) => {
      const k = Math.min(1, (t - start) / ms);
      const eased = 1 - (1 - k) ** 3;
      setAnim({ to, value: Math.round(from + (to - from) * eased) });
      if (k < 1) raf.current = requestAnimationFrame(step);
    };
    raf.current = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf.current);
  }, [to, from, ms, still]);
  if (still) return to;
  // before the first frame of a new count, start from `from`
  return anim && anim.to === to ? anim.value : from;
}
