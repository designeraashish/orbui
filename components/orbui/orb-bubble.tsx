"use client";

import { useMotionValue, useSpring } from "motion/react";
import { useEffect, useRef } from "react";
import { useMotion } from "@/lib/motion";
import { cn } from "@/lib/utils";
import { ORB_COLOR, orbColors, useShader, type OrbColors } from "@/lib/webgl";

export type OrbBubbleState = "idle" | "listening" | "thinking" | "searching" | "creating" | "speaking";

export type OrbBubbleProps = {
  /**
   * What the assistant is doing. Each state is its own motion: "idle" (Ready) rests, "listening" draws in with the
   * voice, "thinking" loops slowly, "searching" roams, "creating" builds, holds and resets, and "speaking" pushes
   * out with the voice. Changes blend, never cut. Defaults to "idle".
   */
  state?: OrbBubbleState;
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
const SPEED: Record<OrbBubbleState, number> = { idle: 0.5, listening: 0.85, thinking: 1, searching: 1.2, creating: 0.8, speaking: 1 };

/** Seconds per build, hold and reset while creating. */
const BUILD_CYCLE = 4.2;

/** The frame shown under reduced motion. */
const STILL = { time: 6.1, wave: 0.4, build: 0.42, spin: 1.2 };

/** The built-in palette: a deep base, then three bright hues. */
const COLORS: OrbColors = { dark: ["#0a0a14", "#ff5fd2", "#5fe1ff", "#ffe066"], light: ["#0a0a14", "#d6249f", "#0a9fd1", "#d9a300"] };

/* A soap bubble: a clear ball whose film shows colour where light bounces off its thin skin. The
   film's thickness swirls and drains slowly down the ball, so bands of colour flow through the
   palette, strongest toward the rim. Idle, it drifts. Listening thins the film, so the colours
   race. Thinking turns the swirl into a slow vortex. Searching moves the bright highlight round
   the ball. Creating forms the film from the top down, holds and lets it clear. Speaking ripples
   the skin with the voice. The middle stays clear, so whatever is behind it shows through. */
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
void main() {
  float R = 0.86 * (1.0 + 0.03 * uLevel * uSpeak);
  // Speaking: the skin ripples with the voice
  vec2 p0 = (gl_FragCoord.xy * 2.0 - uResolution) / min(uResolution.x, uResolution.y);
  R *= 1.0 + 0.02 * uLevel * uSpeak * sin(atan(p0.y, p0.x) * 6.0 + uT * 5.0);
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

  // Film thickness: a swirl that drains down the ball, thinner at the top
  float wind = (0.25 + 1.6 * uThink) * (1.0 - r) + uT * 0.06 * (1.0 + uThink);
  vec2 sp = mat2(cos(wind), -sin(wind), sin(wind), cos(wind)) * q * 1.5;
  sp.y += uT * 0.1;
  float th = fbm(sp + 1.5 * vec2(fbm(sp * 1.3 + uT * 0.05), fbm(sp * 1.3 - uT * 0.04 + 3.0)));
  th = (th + q.y * 0.3) * (1.4 + 1.4 * uListen * (0.6 + uLevel)) + uWave * 0.5 + uTime * 0.02;
  vec3 film = orbHue(th);

  // The film shows most at the rim, where light bounces off it at a glancing angle
  float fres = pow(1.0 - z, 2.0);
  float vis = 0.05 + 0.95 * fres;
  // Creating: the film forms from the top down, then clears
  float front = mix(1.1, -1.1, grow);
  vis *= mix(1.0, smoothstep(front - 0.12, front + 0.12, q.y) * fade, uCreate);

  // Highlights: a window up and to the left, and a small one that roams while searching
  vec2 hl = (q - mix(vec2(-0.4, 0.45), seek, uSearch)) * vec2(1.0, 1.6);
  float spec = 1.0 - smoothstep(0.04, 0.2, length(hl));
  spec += 0.6 * (1.0 - smoothstep(0.02, 0.09, length(q - vec2(0.45, -0.5))));

  // A bubble is all surface: the film, the shared glass highlights, and the roaming one while searching
  vec3 C = film * vis * (0.85 + 0.3 * uLevel) + orbGloss(q, z, px / R, uTime) + vec3(spec * 0.8 * uSearch);
  C = min(C, vec3(1.0)) * inside;
  gl_FragColor = vec4(C, max(C.r, max(C.g, C.b)));
}
`;

export function OrbBubble({ state = "idle", level, size = 120, colors, className }: OrbBubbleProps) {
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
