"use client";

import { useMotionValue, useSpring } from "motion/react";
import { useEffect, useRef } from "react";
import { useMotion } from "@/lib/motion";
import { cn } from "@/lib/utils";
import { ORB_COLOR, orbColors, useShader, type OrbColors } from "@/lib/webgl";

export type OrbCoilState = "idle" | "listening" | "thinking" | "searching" | "creating" | "speaking";

export type OrbCoilProps = {
  /**
   * What the assistant is doing. Each state is its own motion: "idle" (Ready) rests, "listening" draws in with the
   * voice, "thinking" loops slowly, "searching" roams, "creating" builds, holds and resets, and "speaking" pushes
   * out with the voice. Changes blend, never cut. Defaults to "idle".
   */
  state?: OrbCoilState;
  /** Live audio level from 0 to 1. Omit it to use a simulated level. */
  level?: number;
  /** Size of the orb in px, or any CSS length. */
  size?: number | string;
  /**
   * Four colors: a deep base, then three bright hues the orb runs through. Pass a set for each
   * theme ({ light, dark }) to tune it for light surfaces. Leave it out for the built-in palette.
   */
  colors?: OrbColors;
  className?: string;
};

// Pace of the ambient motion, per state
const SPEED: Record<OrbCoilState, number> = { idle: 0.5, listening: 0.8, thinking: 1, searching: 1.2, creating: 0.9, speaking: 1.1 };

/** Seconds per build, hold and reset while creating. */
const BUILD_CYCLE = 4.2;

/** The frame shown under reduced motion. */
const STILL = { time: 6.1, wave: 0.4, build: 0.42, spin: 1.2 };

/** The built-in palette: a deep base, then three bright hues. */
const COLORS: OrbColors = { dark: ["#000814", "#0a6fd6", "#36b6ff", "#bfe3ff"], light: ["#000814", "#0a5fc0", "#1e98e6", "#5fb0f0"] };

/* A spiral of dots tilted in space: dots grow from specks at its heart to round beads at its edge,
   nearer ones larger and brighter, running from white to the palette's blues round the turn, with
   a second faint trail of dust beside it. The dots stream along the spiral on a signed phase, out
   while speaking and in while listening. Idle, it turns slowly. Thinking winds it tighter, inner
   turns faster than outer. Searching swings its tilt round. Creating draws it from the heart
   outward, holds and fades. Speaking swells the beads with the voice. */
const FRAGMENT = `
precision highp float;
${ORB_COLOR}
uniform vec2 uResolution;
uniform float uTime;
uniform float uT;
uniform float uWave;
uniform float uLevel;
uniform float uIdle;
uniform float uListen;
uniform float uThink;
uniform float uSpeak;
uniform float uSearch;
uniform float uCreate;
// Build cycle: the fractional part runs 0 to 1 per build, hold and reset
uniform float uBuild;
// Turns of the slow thinking loop, only advancing while thinking
uniform float uSpin;

const float TAU = 6.2831853;

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}

float fbm(vec2 p) {
  float a = 0.5;
  float s = 0.0;
  for (int i = 0; i < 4; i++) {
    s += a * noise(p);
    p = p * 2.03 + vec2(1.7, 9.2);
    a *= 0.5;
  }
  return s;
}
mat2 rot2(float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }
vec3 hash3(vec3 p) {
  p = vec3(dot(p, vec3(127.1, 311.7, 74.7)), dot(p, vec3(269.5, 183.3, 246.1)), dot(p, vec3(113.5, 271.9, 124.6)));
  return fract(sin(p) * 43758.5453);
}

vec3 coil(float t, float turns, float spin, float ox) {
  float rho = 0.06 + 0.94 * pow(t, 0.85);
  float th = t * turns * TAU + spin + ox + uThink * sin(uSpin) * (1.0 - t) * 2.5;
  vec3 P = vec3(rho * cos(th), rho * sin(th), 0.12 * (t - 0.5));
  float rx = 0.78 + 0.12 * sin(uT * 0.3) + uSearch * 0.45 * sin(uT * 1.2);
  float rz = 0.55 + uSearch * 0.6 * sin(uT * 0.7);
  P.yz = rot2(rx) * P.yz;
  P.xy = rot2(rz) * P.xy;
  return P;
}
void main() {
  float R = 0.9;
  float res = min(uResolution.x, uResolution.y);
  vec2 p = (gl_FragCoord.xy * 2.0 - uResolution) / res;
  float px = 2.0 / res;
  vec2 q = p / R;
  float r = length(q);
  float inside = 1.0 - smoothstep(1.0 - px / R, 1.0 + px / R, r);
  float z = sqrt(max(0.0, 1.0 - r * r));
  float a = atan(q.y, q.x);

  // Creating: how far the build has got, and the fade as it resets
  float ph = fract(uBuild);
  float grow = clamp(ph / 0.55, 0.0, 1.0);
  float fade = 1.0 - smoothstep(0.8, 0.97, ph);

  // Searching: a point that roams the ball
  vec2 seek = vec2(0.5 * sin(uT * 1.3), 0.42 * sin(uT * 0.9 + 1.2));

  float spin = uT * 0.25;
  float turns = 3.0 + 0.6 * uThink;
  float flow = uT * 0.015 - uWave * 0.06;
  vec3 L = vec3(0.0);
  const int NA = 150;
  for (int i = 0; i < NA; i++) {
    float t = fract((float(i) + 0.5) / float(NA) + flow);
    vec3 P = coil(t, turns, spin, 0.0);
    float zc = 2.4 - P.z;
    vec2 sp = P.xy * 2.25 / zc;
    float persp = 2.4 / zc;
    float pulse = 1.0 + 0.7 * uLevel * uSpeak * (0.5 + 0.5 * sin(t * 18.0 - uWave * 5.0));
    float rad = (0.006 + 0.05 * t) * persp * pulse;
    float show = smoothstep(0.0, 0.04, t) * smoothstep(1.0, 0.94, t);
    show *= mix(1.0, step(t, grow) * fade, uCreate);
    float th = t * turns * TAU + spin;
    vec3 col = mix(mix(orbHue(t * 0.5 + uTime * 0.02), uC3, 0.2), vec3(0.88, 0.94, 1.0), 0.15 + 0.6 * (0.5 + 0.5 * sin(th + 2.2)));
    float dd = length(q - sp);
    float bright = (0.55 + 0.6 * smoothstep(-0.3, 0.3, P.z)) * (1.0 + 0.5 * uLevel * (uSpeak + uListen));
    L += col * (smoothstep(rad, rad - px * 1.3 / R, dd) + 0.15 * exp(-dd * dd / (rad * rad * 4.0))) * bright * show;
  }
  // The dust trail beside it
  const int NB = 60;
  for (int i = 0; i < NB; i++) {
    float t = fract((float(i) + 0.5) / float(NB) + flow * 0.7);
    vec3 P = coil(0.55 + 0.45 * t, 1.6, spin, 2.6) * 1.08;
    float zc = 2.4 - P.z;
    vec2 sp = P.xy * 2.25 / zc;
    float rad = 0.0035 + 0.004 * t;
    float show = smoothstep(0.0, 0.1, t) * smoothstep(1.0, 0.8, t) * mix(1.0, step(0.55 + 0.45 * t, grow) * fade, uCreate);
    L += uC3 * smoothstep(rad, rad - px * 1.3 / R, length(q - sp)) * 0.7 * show;
  }

  vec3 C = orbTone(L);
  gl_FragColor = vec4(C, max(C.r, max(C.g, C.b)));
}
`;

export function OrbCoil({ state = "idle", level, size = 120, colors, className }: OrbCoilProps) {
  const m = useMotion();
  const reduce = m.reduce;
  const sim = useRef({
    clock: 0,
    time: STILL.time,
    wave: STILL.wave,
    speed: SPEED[state],
    idle: Number(state === "idle"),
    listen: Number(state === "listening"),
    think: Number(state === "thinking"),
    speak: Number(state === "speaking"),
    search: Number(state === "searching"),
    create: Number(state === "creating"),
    build: 0,
    spin: 0,
  });

  // The emphasis spring decides how organic the pulse feels
  const rawLevel = useMotionValue(0);
  const { visualDuration, bounce } = m.spec.spring.emphasis;
  const smoothLevel = useSpring(rawLevel, { visualDuration: visualDuration * 0.5 * m.scale, bounce });

  const { ref, ready, invalidate } = useShader({
    fragment: FRAGMENT,
    transparent: true,
    colors: orbColors(colors, COLORS),
    uniforms: ({ delta }) => {
      const s = sim.current;
      const idle = Number(state === "idle");
      const listen = Number(state === "listening");
      const think = Number(state === "thinking");
      const speak = Number(state === "speaking");
      const search = Number(state === "searching");
      const create = Number(state === "creating");

      if (reduce) {
        // One still frame that still says which state it is in
        return { uT: STILL.time, uWave: STILL.wave, uLevel: level ?? 0.3, uIdle: idle, uListen: listen, uThink: think, uSpeak: speak, uSearch: search, uCreate: create, uBuild: STILL.build, uSpin: STILL.spin };
      }

      // State weights ease toward the new state, so layers crossfade instead of cutting
      const dt = delta / m.scale;
      const ease = 1 - Math.exp(-dt * 2.5);
      s.clock += dt;
      s.speed += (SPEED[state] - s.speed) * ease;
      s.idle += (idle - s.idle) * ease;
      s.listen += (listen - s.listen) * ease;
      s.think += (think - s.think) * ease;
      s.speak += (speak - s.speak) * ease;
      // Creating starts its build from nothing when it comes in from another state
      if (create && s.create < 0.02) s.build = 0;
      s.search += (search - s.search) * ease;
      s.create += (create - s.create) * ease;
      s.build += (create * dt) / BUILD_CYCLE;
      s.spin += s.think * dt;
      s.time += s.speed * dt;

      const lvl = Math.max(0, smoothLevel.get());
      // A signed travel phase: reversing direction slows, stops and turns, never jumps
      s.wave += (s.speak * (0.25 + 0.5 * lvl) - s.listen * (0.15 + 0.5 * lvl) + s.idle * 0.04) * dt;

      const ms = s.clock * 1000;
      const wobble = Math.abs(Math.sin(ms / 140) * Math.sin(ms / 53 + 1));
      const breathing = 0.08 * (0.5 + 0.5 * Math.sin(ms / 900));
      rawLevel.set(level ?? (state === "speaking" ? 0.2 + 0.8 * wobble : state === "listening" ? 0.1 + 0.35 * wobble : breathing));

      return { uT: s.time, uWave: s.wave, uLevel: lvl, uIdle: s.idle, uListen: s.listen, uThink: s.think, uSpeak: s.speak, uSearch: s.search, uCreate: s.create, uBuild: s.build, uSpin: s.spin };
    },
    animate: () => !reduce,
  });

  // Restart the loop when reduced motion turns off; with it on, repaint the still frame
  useEffect(() => {
    invalidate();
  }, [reduce, state, level, invalidate]);

  return (
    <div
      role="img"
      aria-label={`Voice assistant ${state}`}
      className={cn("relative shrink-0", className)}
      style={{ width: size, height: size }}
    >
      {/* Static fallback until (or unless) WebGL paints: a flat disc */}
      <div
        aria-hidden
        className={cn("absolute inset-[7%] rounded-full transition-opacity duration-(--motion-duration-slow) ease-out", ready && "opacity-0")}
        style={{ background: "var(--orb-1)" }}
      />
      <div ref={ref} aria-hidden className="absolute inset-0" />
    </div>
  );
}
