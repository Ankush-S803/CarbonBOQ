"use client";

/**
 * Motion presets. Durations 150–450 ms, one easing curve, never bouncy.
 * Every preset comes from `useMotion()`, which reads `useReducedMotion()` and collapses
 * each transition to an instant one that lands on the identical end state.
 */
import {
  animate,
  type TargetAndTransition,
  type Transition,
  useInView,
  useReducedMotion,
  type Variants,
} from "motion/react";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";

export const EASE = [0.2, 0.8, 0.2, 1] as const;
export const DUR = { fast: 0.15, base: 0.3, slow: 0.45 } as const;

const INSTANT: Transition = { duration: 0 };

export interface MotionPresets {
  reduced: boolean;
  /** Fade in with an 8 px rise. */
  fadeUp: Variants;
  /** Parent that staggers its children's `fadeUp`. */
  stagger: Variants;
  /** Bar that grows from its start edge (scaleX 0 → 1). */
  drawBar: Variants;
  /** Route-level enter. */
  pageEnter: {
    initial: TargetAndTransition;
    animate: TargetAndTransition;
    transition: Transition;
  };
  /** For `layout` / `layoutId` animations. */
  layoutShift: Transition;
  /** Horizontal slide in the direction of travel (+1 forward, −1 back). */
  slide: Variants;
}

export function presets(reduced: boolean): MotionPresets {
  const t = (duration: number, delay = 0): Transition =>
    reduced ? INSTANT : { duration, delay, ease: EASE };
  return {
    reduced,
    fadeUp: {
      hidden: reduced ? { opacity: 1, y: 0 } : { opacity: 0, y: 8 },
      show: { opacity: 1, y: 0, transition: t(DUR.base) },
    },
    stagger: {
      hidden: {},
      show: { transition: reduced ? INSTANT : { staggerChildren: 0.06 } },
    },
    drawBar: {
      hidden: reduced ? { scaleX: 1 } : { scaleX: 0 },
      show: (i: number = 0) => ({
        scaleX: 1,
        transition: t(DUR.slow, i * 0.12),
      }),
    },
    pageEnter: {
      initial: reduced ? { opacity: 1, y: 0 } : { opacity: 0, y: 8 },
      animate: { opacity: 1, y: 0 },
      transition: t(DUR.base),
    },
    layoutShift: reduced ? INSTANT : { duration: DUR.base, ease: EASE },
    slide: {
      enter: (dir: number) =>
        reduced ? { opacity: 1, x: 0 } : { opacity: 0, x: dir * 32 },
      center: { opacity: 1, x: 0, transition: t(DUR.base) },
      exit: (dir: number) =>
        reduced
          ? { opacity: 1, x: 0, transition: INSTANT }
          : { opacity: 0, x: dir * -32, transition: t(DUR.fast) },
    },
  };
}

export function useMotion(): MotionPresets {
  return presets(useReducedMotion() ?? false);
}

/**
 * Animated number. Counts from the previous value (0 on first show) to `value` once the
 * element is in view. With reduced motion it shows `value` immediately.
 */
const noop = () => () => {};

export function useCountUp<T extends HTMLElement = HTMLSpanElement>(
  value: number,
  {
    duration = DUR.slow * 2.2,
    once = true,
  }: { duration?: number; once?: boolean } = {},
) {
  const ref = useRef<T>(null);
  // Server render and hydration both start at 0, so the markup always matches; the
  // final value is in the sr-only twin (CountUp) for crawlers and assistive tech.
  const hydrated = useSyncExternalStore(
    noop,
    () => true,
    () => false,
  );
  const reduced = (useReducedMotion() ?? false) && hydrated;
  const inView = useInView(ref, { once, amount: 0.4 });
  const [shown, setShown] = useState(0);
  const from = useRef(0);

  useEffect(() => {
    if (reduced) {
      from.current = value;
      return;
    }
    if (!inView) return;
    const controls = animate(from.current, value, {
      duration,
      ease: EASE,
      onUpdate: (v) => {
        from.current = v;
        setShown(v);
      },
    });
    return () => controls.stop();
  }, [value, inView, reduced, duration]);

  return { ref, value: reduced ? value : shown };
}
