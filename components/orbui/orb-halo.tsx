"use client";

import { useMotionValue, useSpring } from "motion/react";
import { useEffect, useRef } from "react";
import { useMotion } from "@/lib/motion";
import { cn } from "@/lib/utils";
import { useShader } from "@/lib/webgl";

export type OrbHaloState = "idle" | "listening" | "thinking" | "searching" | "creating" | "speaking";

export type OrbHaloProps = {
  /**
   * What the assistant is doing. Each state is its own ring motion, and changes blend:
   * idle (Ready) sends one slow ping out; listening draws round rings in, bunching up
   * and brightening as they reach the core; thinking holds three rings with comets
   * circling them in turn; searching sweeps a radar arm round, lighting the rings it
   * passes; creating draws three rings on stroke by stroke, holds, and clears; speaking
   * ripples rings outward that wobble with the voice.
   * @default "idle"
   */
  state?: OrbHaloState;
  /** Live audio level from 0 to 1. Omit it to use a simulated level. */
  level?: number;
  /** Size of the orb's box in px, or any CSS length. Rings ripple a little past it. */
  size?: number | string;
  className?: string;
};

// Pace of the ambient motion (idle ping, thinking arcs, ring wobble), per state
const SPEED: Record<OrbHaloState, number> = {
  idle: 0.5,
  listening: 0.8,
  thinking: 0.9,
  searching: 1.2,
  creating: 0.8,
  speaking: 1,
};

/** Seconds for one creating cycle: draw, hold, clear. */
const BUILD = 4.6;

/** The frame shown under reduced motion. */
const STILL = { time: 9.3, wave: 0.35, inward: 0.35, sweep: 2.2, build: 0.3 };

/* Thin rings of light around a dark core, in six layers that crossfade
   by state weight: one slow sonar ping (idle), round rings drawn in that
   bunch up and brighten toward the core (listening), three still rings
   with comet arcs circling in alternate directions (thinking), a radar arm
   sweeping round and lighting the rings behind it (searching), three rings
   drawn on stroke by stroke, held and cleared (creating), and rings
   rippling outward whose radii wobble with the voice (speaking). uWave,
   uInward, uSweep and uBuild are phases integrated on the CPU.
   Rings use the ink color: light on dark themes, graphite on light ones.
   The host is 1.4× the orb's box, so 0.714 ≈ the box edge. */
const FRAGMENT = `
precision highp float;
uniform vec2 uResolution;
uniform float uT;
uniform float uWave;
uniform float uInward;
uniform float uSweep;
uniform float uBuild;
uniform float uLevel;
uniform float uIdle;
uniform float uListen;
uniform float uThink;
uniform float uSearch;
uniform float uCreate;
uniform float uSpeak;
uniform vec3 uDark;
uniform vec3 uMid;
uniform vec3 uLight;
uniform vec3 uInk;

const float CORE = 0.33;
const float INNER = 0.37;
const float OUTER = 0.97;
const float TAU = 6.2831853;

// A thin anti-aliased line of half-width w with a faint glow around it
float ring(float d, float w, float px) {
  return 1.0 - smoothstep(w, w + px * 1.5, d) + 0.1 * exp(-d * d * 1400.0);
}

void main() {
  float res = min(uResolution.x, uResolution.y);
  vec2 p = (gl_FragCoord.xy * 2.0 - uResolution) / res;
  float px = 2.0 / res;
  float r = length(p);
  float a = atan(p.y, p.x);
  float w = max(px * 0.5, 0.0028);

  float light = 0.0;

  // Idle: one slow ping that leaves the core and fades as it widens
  float ping = fract(uT * 0.14);
  float pingR = mix(INNER, 0.86, sqrt(ping));
  light += uIdle * ring(abs(r - pingR), w, px) * smoothstep(0.0, 0.08, ping) * pow(1.0 - ping, 2.0) * 0.9;

  // Listening: perfectly round rings drawn in from the edge; they bunch up and
  // brighten as they near the core, and are swallowed there
  if (uListen > 0.001) {
    for (int i = 0; i < 5; i++) {
      float ph = fract(uInward + float(i) / 5.0);
      float rr = mix(INNER, OUTER, ph * ph);
      float fade = smoothstep(1.0, 0.75, ph) * smoothstep(0.0, 0.06, ph) * (0.35 + 0.65 * (1.0 - ph));
      light += uListen * ring(abs(r - rr), w, px) * fade * (0.7 + 0.6 * uLevel);
    }
  }

  // Speaking: rings rippling out from the core, wobbling with the voice
  if (uSpeak > 0.001) {
    for (int i = 0; i < 5; i++) {
      float fi = float(i);
      float ph = fract(uWave + fi / 5.0);
      float wob = (0.01 + 0.08 * uLevel) * ph;
      wob *= sin(a * 3.0 + uT * 1.7 + fi * 2.1) * 0.6 + sin(a * 5.0 - uT * 2.3 + fi * 1.3) * 0.4;
      float rr = mix(INNER, OUTER, sqrt(ph)) + wob;
      float fade = smoothstep(0.0, 0.08, ph) * pow(1.0 - ph, 1.4);
      light += uSpeak * ring(abs(r - rr), w * (1.0 + uLevel), px) * fade * (0.6 + 0.7 * uLevel);
    }
  }

  // Searching: a radar arm sweeps round, lighting the rings and the gaps behind it
  if (uSearch > 0.001) {
    float behind = mod(uSweep - a, TAU);
    float trail = exp(-behind * 2.2);
    float arm = (1.0 - smoothstep(w, w + px * 1.5, abs(sin(behind)) * r)) * step(behind, 1.5) * step(INNER, r) * (1.0 - smoothstep(0.84, 0.86, r));
    float scope = 0.0;
    for (int i = 0; i < 3; i++) {
      scope += ring(abs(r - (0.5 + float(i) * 0.17)), w, px);
    }
    float inside = step(INNER, r) * (1.0 - smoothstep(0.84, 0.86, r));
    light += uSearch * (arm * 0.95 + scope * (0.12 + 0.85 * trail) + inside * trail * 0.12);
  }

  // Creating: three rings drawn on like pen strokes, one after another, held, then cleared
  if (uCreate > 0.001) {
    float clear = 1.0 - smoothstep(0.74, 0.9, uBuild);
    for (int i = 0; i < 3; i++) {
      float fi = float(i);
      float rr = 0.5 + fi * 0.15;
      float drawn = smoothstep(fi * 0.13, fi * 0.13 + 0.3, uBuild);
      float start = fi * 2.1 + 1.57;
      float along = mod(start - a, TAU) / TAU;
      float stroke = 1.0 - smoothstep(drawn - 0.004, drawn, along);
      float tip = exp(-pow((along - drawn) * 30.0, 2.0)) * step(0.01, drawn) * (1.0 - step(0.999, drawn));
      light += uCreate * ring(abs(r - rr), w, px) * (stroke * 0.8 + tip * 0.9) * clear;
    }
  }

  // Thinking: three still rings, each with a comet arc chasing around it
  if (uThink > 0.001) {
    for (int i = 0; i < 3; i++) {
      float fi = float(i);
      float rr = INNER + 0.07 + fi * 0.1;
      float dir = fi == 1.0 ? -1.0 : 1.0;
      float head = uT * (1.6 - fi * 0.3) + fi * 2.1;
      float behind = mod((head - a * dir), TAU);
      float comet = exp(-behind * 1.5) * (1.0 - smoothstep(TAU - 0.12, TAU, behind));
      light += uThink * ring(abs(r - rr), w, px) * (0.14 + 0.95 * comet) * (1.0 - fi * 0.18);
    }
  }

  // A faint ring hugging the core, always there
  light += ring(abs(r - INNER), w, px) * (0.18 + 0.25 * uLevel);

  // The core: dark glass, lit softly from the top left, glowing with the voice
  float coreR = CORE * (1.0 + 0.05 * uLevel);
  float coreA = 1.0 - smoothstep(coreR - px, coreR + px, r);
  vec2 q = p / coreR;
  float key = clamp(1.0 - length(q - vec2(-0.4, 0.45)) * 0.75, 0.0, 1.0);
  vec3 core = mix(uDark * 0.5, uMid * 0.75, key * key * 0.55);
  core += uLight * (0.04 + 0.3 * uLevel * (uSpeak + 0.5 * uListen)) * pow(clamp(1.0 - length(q), 0.0, 1.0), 2.0);
  core += uLight * smoothstep(0.82, 1.0, length(q)) * 0.22;
  core = clamp(core, 0.0, 1.0);

  float ringA = clamp(light, 0.0, 1.0) * (1.0 - coreA);
  gl_FragColor = vec4(uInk * ringA + core * coreA * (1.0 - ringA), ringA + coreA * (1.0 - ringA));
}
`;

export function OrbHalo({ state = "idle", level, size = 120, className }: OrbHaloProps) {
  const m = useMotion();
  const reduce = m.reduce;
  const sim = useRef({
    clock: 0,
    time: STILL.time,
    wave: STILL.wave,
    inward: STILL.inward,
    sweep: STILL.sweep,
    build: 0,
    speed: SPEED[state],
    idle: Number(state === "idle"),
    listen: Number(state === "listening"),
    think: Number(state === "thinking"),
    search: Number(state === "searching"),
    create: Number(state === "creating"),
    speak: Number(state === "speaking"),
  });

  // The emphasis spring decides how organic the pulse feels
  const rawLevel = useMotionValue(0);
  const { visualDuration, bounce } = m.spec.spring.emphasis;
  const smoothLevel = useSpring(rawLevel, { visualDuration: visualDuration * 0.5 * m.scale, bounce });

  const { ref, ready, invalidate } = useShader({
    fragment: FRAGMENT,
    transparent: true,
    colors: { uDark: "--orb-1", uMid: "--orb-2", uLight: "--orb-3", uInk: "--text-primary" },
    uniforms: ({ delta }) => {
      const s = sim.current;
      const idle = Number(state === "idle");
      const listen = Number(state === "listening");
      const think = Number(state === "thinking");
      const search = Number(state === "searching");
      const create = Number(state === "creating");
      const speak = Number(state === "speaking");

      if (reduce) {
        // One still frame that still says which state it is in
        return {
          uT: STILL.time,
          uWave: STILL.wave,
          uInward: STILL.inward,
          uSweep: STILL.sweep,
          uBuild: STILL.build,
          uLevel: level ?? 0.15,
          uIdle: idle,
          uListen: listen,
          uThink: think,
          uSearch: search,
          uCreate: create,
          uSpeak: speak,
        };
      }

      const dt = delta / m.scale;
      const ease = 1 - Math.exp(-dt * 2.5);
      s.clock += dt;
      s.speed += (SPEED[state] - s.speed) * ease;
      // Creating starts from blank each time it comes in
      if (create && s.create < 0.02) s.build = 0;
      s.idle += (idle - s.idle) * ease;
      s.listen += (listen - s.listen) * ease;
      s.think += (think - s.think) * ease;
      s.search += (search - s.search) * ease;
      s.create += (create - s.create) * ease;
      s.speak += (speak - s.speak) * ease;
      s.time += s.speed * dt;
      s.build = (s.build + dt / BUILD) % 1;

      const lvl = Math.max(0, smoothLevel.get());
      // Out with the voice (faster when louder); in while listening (faster when louder); one sweep a second and a half
      s.wave = (s.wave + (0.3 + 0.35 * lvl) * dt) % 1;
      s.inward = (s.inward + 1 - (0.28 + 0.3 * lvl) * dt) % 1;
      s.sweep = (s.sweep + 4.2 * dt) % (Math.PI * 2);

      const ms = s.clock * 1000;
      const wobble = Math.abs(Math.sin(ms / 140) * Math.sin(ms / 53 + 1));
      const breathing = 0.08 * (0.5 + 0.5 * Math.sin(ms / 900));
      rawLevel.set(level ?? (state === "speaking" ? 0.2 + 0.8 * wobble : state === "listening" ? 0.1 + 0.35 * wobble : breathing));

      return {
        uT: s.time,
        uWave: s.wave,
        uInward: s.inward,
        uSweep: s.sweep,
        uBuild: s.build,
        uLevel: lvl,
        uIdle: s.idle,
        uListen: s.listen,
        uThink: s.think,
        uSearch: s.search,
        uCreate: s.create,
        uSpeak: s.speak,
      };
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
      {/* Static fallback until (or unless) WebGL paints: just the core */}
      <div
        aria-hidden
        className={cn("absolute inset-[27%] rounded-full transition-opacity duration-(--motion-duration-slow) ease-out", ready && "opacity-0")}
        style={{ background: "radial-gradient(circle at 34% 28%, var(--orb-2), var(--orb-1) 60%)" }}
      />
      <div ref={ref} aria-hidden className="absolute -inset-[20%]" />
    </div>
  );
}
