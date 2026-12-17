"use client";

import { useReducedMotion, useTransform, useVelocity, type MotionValue, type Transition } from "motion/react";
import { createContext, useContext, useMemo, type ReactNode } from "react";

/* ============================================================
   MOTION
   One fixed set of values for every component, taken from Emil
   Kowalski's skills (emil-design-eng, animate, choreograph,
   apple-design, animation-performance, review-animations).
   There are no presets: every component moves the same way.
   The rules for using it are in docs/design-system.md.
   ============================================================ */

type Bezier = readonly [number, number, number, number];
type SpringToken = { visualDuration: number; bounce: number };

export type MotionSpec = {
  ease: { out: Bezier; inOut: Bezier; drawer: Bezier };
  duration: { fast: number; base: number; slow: number; slower: number };
  spring: { micro: SpringToken; base: SpringToken; layout: SpringToken; emphasis: SpringToken; elastic: SpringToken };
  distance: { sm: number; md: number; lg: number };
  blur: number;
  scaleFrom: number;
  pressScale: number;
  stagger: number;
  loop: number;
  stretch: number;
  rubberBand: number;
  tempo: number;
};

export const motionSpec: MotionSpec = {
  ease: {
    /** Entering and exiting. Strong ease-out: starts fast, feels responsive. Never ease-in on UI. */
    out: [0.23, 1, 0.32, 1],
    /** Moving or morphing something already on screen. */
    inOut: [0.77, 0, 0.175, 1],
    /** Drawers and sheets (iOS-like). */
    drawer: [0.32, 0.72, 0, 1],
  },
  /** Seconds. UI stays under 300ms; `slower` is only for modals, drawers and sheets. */
  duration: { fast: 0.15, base: 0.2, slow: 0.25, slower: 0.4 },
  /** Critically damped by default (bounce 0). Bounce only after a gesture that carried momentum. */
  spring: {
    /** Toggles, icons, presses */
    micro: { visualDuration: 0.2, bounce: 0 },
    /** Entrances and exits */
    base: { visualDuration: 0.3, bounce: 0 },
    /** Size and position changes */
    layout: { visualDuration: 0.35, bounce: 0 },
    /** Success states, rare moments */
    emphasis: { visualDuration: 0.4, bounce: 0.1 },
    /** Drag release, flicks: the only place bounce belongs */
    elastic: { visualDuration: 0.4, bounce: 0.2 },
  },
  /** Travel in px for enter and exit. */
  distance: { sm: 4, md: 8, lg: 12 },
  /** Blur in px while a crossfade is in flight. Subtle; never a resting state. */
  blur: 2,
  /** Never scale from 0. */
  scaleFrom: 0.95,
  /** Pressed scale for anything pressable. */
  pressScale: 0.97,
  /** Seconds between staggered items (30–80ms; total under ~300ms). */
  stagger: 0.05,
  /** Seconds per cycle of a small ambient loop, such as typing dots. */
  loop: 1.2,
  /** Squash & stretch is off: shapes stay rigid. */
  stretch: 0,
  /** How far a drag follows past its limits, 0–1 (friction, not a wall). */
  rubberBand: 0.15,
  /**
   * Speed of ambient animation (orbs, dot and line agent states, shaders):
   * 1 is real time. Below 1 keeps loops calm and readable.
   */
  tempo: 0.7,
};
export type SpringRole = keyof MotionSpec["spring"];
export type DurationRole = keyof MotionSpec["duration"];
export type EaseRole = keyof MotionSpec["ease"];

const ScaleContext = createContext(1);

/** Multiplies every duration below it. `scale={4}` plays at 0.25×, for checking motion in slow motion. */
export function MotionScaleProvider({ scale, children }: { scale: number; children: ReactNode }) {
  return <ScaleContext value={scale}>{children}</ScaleContext>;
}

/* ── The hook every component uses ───────────────────────── */

export function useMotion() {
  const scale = useContext(ScaleContext);
  const reduce = useReducedMotion() ?? false;

  return useMemo(() => {
    const p = motionSpec;
    const blur = (px = p.blur) => `blur(${px}px)`;

    const spring = (role: SpringRole = "base"): Transition => ({
      type: "spring",
      bounce: p.spring[role].bounce,
      visualDuration: p.spring[role].visualDuration * scale,
    });

    const tween = (d: DurationRole | number = "base", e: EaseRole = "out"): Transition => ({
      duration: (typeof d === "number" ? d : p.duration[d]) * scale,
      ease: p.ease[e],
    });

    // Reduced motion keeps the fade and drops movement, so the presets work without a MotionConfig
    const fadeOnly = () => ({
      initial: { opacity: 0 },
      animate: { opacity: 1 },
      exit: { opacity: 0, transition: tween("fast") },
      transition: tween("fast"),
    });

    return {
      spec: p,
      scale,
      reduce,
      spring,
      tween,
      blur,
      distance: p.distance,
      /** Scale a millisecond value, for timers that drive animation. */
      ms: (value: number) => value * scale,
      /** Delay for the i-th staggered child. */
      stagger: (i: number) => i * p.stagger * scale,
      /** Pressed state: a subtle shrink. */
      press: { scaleX: p.pressScale * (1 + p.stretch * 0.5), scaleY: p.pressScale * (1 - p.stretch * 0.5) },
      stretch: p.stretch,
      rubberBand: p.rubberBand,
      /** Rubber-band drag that springs back to where it started. Pair with useStretch for squash & stretch. */
      drag: (axis: boolean | "x" | "y" = true) => ({
        drag: axis,
        dragElastic: p.rubberBand,
        dragSnapToOrigin: true,
        dragTransition: { bounceStiffness: 400, bounceDamping: 40 * (1 - p.spring.elastic.bounce) + 8 },
        transition: spring("elastic"),
      }),

      /** Rise into place from below. Reduced motion: a plain fade, no travel or blur. */
      fadeUp: (distance = p.distance.md) =>
        reduce
          ? fadeOnly()
          : {
              initial: { opacity: 0, y: distance, filter: blur() },
              animate: { opacity: 1, y: 0, filter: blur(0) },
              exit: { opacity: 0, y: -distance / 2, filter: blur(), transition: tween("fast") },
              transition: spring("base"),
            },
      /** Pop in from a smaller scale — icons, badges. Reduced motion: a plain fade. */
      pop: () =>
        reduce
          ? fadeOnly()
          : {
              initial: { opacity: 0, scale: p.scaleFrom, filter: blur() },
              animate: { opacity: 1, scale: 1, filter: blur(0) },
              exit: { opacity: 0, scale: p.scaleFrom, filter: blur(), transition: tween("fast") },
              transition: spring("micro"),
            },
      /** Vertical swap for labels whose text changes. Reduced motion: a crossfade. */
      swap: () =>
        reduce
          ? fadeOnly()
          : {
              initial: { opacity: 0, y: p.distance.md, filter: blur() },
              animate: { opacity: 1, y: 0, filter: blur(0) },
              exit: { opacity: 0, y: -p.distance.md, filter: blur(), transition: tween("fast") },
              transition: tween("base"),
            },
      /** Height auto expand / collapse. Reduced motion: the height jumps and the content fades. */
      collapse: () =>
        reduce
          ? {
              initial: { height: 0, opacity: 0 },
              animate: { height: "auto", opacity: 1 },
              exit: { height: 0, opacity: 0, transition: { height: { duration: 0 }, opacity: tween("fast") } },
              transition: { height: { duration: 0 }, opacity: tween("fast") },
            }
          : {
              initial: { height: 0, opacity: 0 },
              animate: { height: "auto", opacity: 1 },
              exit: { height: 0, opacity: 0, transition: tween("base", "inOut") },
              transition: spring("layout"),
            },
    };
  }, [scale, reduce]);
}

/**
 * Squash & stretch driven by velocity. Pass the motion values that move
 * the element; returns scaleX / scaleY for its style. Rigid when the
 * stretch is 0 or reduced motion is on.
 */
export function useStretch(x: MotionValue<number>, y?: MotionValue<number>, maxVelocity = 1600) {
  const m = useMotion();
  const amount = m.reduce ? 0 : m.spec.stretch;
  const vx = useVelocity(x);
  const vy = useVelocity(y ?? x);
  const speed = (v: number) => Math.min(Math.abs(v) / maxVelocity, 1) * amount;

  const scaleX = useTransform(() => {
    const ax = speed(vx.get());
    const ay = y ? speed(vy.get()) : 0;
    return 1 + ax - (y ? ay : ax) * 0.6;
  });
  const scaleY = useTransform(() => {
    const ax = speed(vx.get());
    const ay = y ? speed(vy.get()) : 0;
    return y ? 1 + ay - ax * 0.6 : 1 - ax * 0.6;
  });
  return { scaleX, scaleY };
}
