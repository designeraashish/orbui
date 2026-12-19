"use client";

import { motion, useMotionValue, useSpring, useTransform } from "motion/react";
import { useEffect, useRef } from "react";
import { useMotion } from "@/lib/motion";
import { cn } from "@/lib/utils";
import { useShader } from "@/lib/webgl";

export type OrbGlassState = "idle" | "listening" | "thinking" | "searching" | "creating" | "speaking";

export type OrbGlassProps = {
  /**
   * What the assistant is doing. Each state gathers the smoke its own way, and changes
   * blend: idle (Ready) lets it drift through the whole sphere; listening draws it into
   * a dense knot in the middle that tightens with the voice; thinking winds it into a
   * tilted ring that churns round on itself; searching pulls it into one bright clump
   * that roams the glass; creating fills the sphere with smoke from the bottom up,
   * holds, and clears; speaking pushes shells of smoke outward with the voice.
   * @default "idle"
   */
  state?: OrbGlassState;
  /** Live audio level from 0 to 1. Omit it to use a simulated level. */
  level?: number;
  /** Diameter in px, or any CSS length such as "100%". */
  size?: number | string;
  className?: string;
};

// How fast the smoke churns, per state
const SPEED: Record<OrbGlassState, number> = {
  idle: 0.35,
  listening: 0.45,
  thinking: 0.8,
  searching: 0.7,
  creating: 0.45,
  speaking: 0.75,
};

/** Seconds for one creating cycle: fill, hold, clear. */
const BUILD = 4.6;

/** The frame shown under reduced motion. */
const STILL = { time: 7, clock: 2, rings: 0.3, build: 0.3 };

/* A dark glass sphere with silky smoke inside. Each pixel refracts into
   the sphere (IOR 1.45) and marches the chord through a twisted fbm
   field; thin sheets where the field crosses a threshold read as silk,
   and their brightest folds glint like internal caustics. Each state
   masks where the smoke may gather, crossfaded by weight: everywhere
   (idle), a knot in the middle it is drawn into (listening), a tilted
   ring (thinking), one roaming clump (searching), a level rising from
   the bottom (creating) or shells moving outward (speaking). On top: a
   caustic crescent where the glass focuses the key light, a fresnel rim
   and a crisp window highlight. The host is 1.4× the orb's box, so
   R = 0.7 ≈ the box edge. */
const FRAGMENT = `
precision highp float;
uniform vec2 uResolution;
uniform float uT;
uniform float uLevel;
uniform float uIdle;
uniform float uListen;
uniform float uThink;
uniform float uSearch;
uniform float uCreate;
uniform float uSpeak;
uniform float uClock;
uniform float uIn;
uniform float uOut;
uniform float uBuild;
uniform vec3 uDark;
uniform vec3 uMid;
uniform vec3 uLight;

const float R = 0.69;
const int STEPS = 24;
const float TAU = 6.2831853;

vec3 gSeek;
vec3 gAxis;
float gFill;
float gClear;

float hash3(vec3 p) {
  p = fract(p * 0.3183099 + 0.1);
  p *= 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}

float noise(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash3(i), hash3(i + vec3(1, 0, 0)), f.x), mix(hash3(i + vec3(0, 1, 0)), hash3(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(hash3(i + vec3(0, 0, 1)), hash3(i + vec3(1, 0, 1)), f.x), mix(hash3(i + vec3(0, 1, 1)), hash3(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}

float fbm(vec3 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 3; i++) {
    v += a * noise(p);
    p = p * 2.07 + vec3(1.7, 9.2, 3.4);
    a *= 0.5;
  }
  return v;
}

// Smoke density at a point inside the unit sphere
float smoke(vec3 q) {
  vec3 q0 = q;
  float r0 = length(q0);
  // Listening: the smoke streams in toward the middle
  q += (q0 / max(r0, 0.15)) * uIn * uListen;
  // Twist around the vertical axis so the volume churns like stirred silk;
  // thinking winds it into a tighter vortex
  float tw = uT * 0.5 + q.y * (1.3 + 1.4 * uThink);
  float c = cos(tw);
  float s = sin(tw);
  q = vec3(c * q.x - s * q.z, q.y, s * q.x + c * q.z);
  q = q * (1.35 + 0.3 * uListen) + vec3(0.0, -uT * 0.3, uT * 0.1);
  float f = fbm(q + 0.5 * vec3(noise(q * 0.8 + 3.1), 0.0, noise(q * 0.8 - 1.7)));
  float silk = clamp(1.0 - abs(f - 0.47) * 5.5, 0.0, 1.0);
  float dens = silk * silk * silk + smoothstep(0.52, 0.8, f) * 0.12;

  // Listening: a dense knot in the middle, pulled tighter by the voice
  float knot = 1.0 - smoothstep(0.12, 0.52 - 0.18 * uLevel, r0);
  // Thinking: a tilted ring, which the twist above churns round on itself
  float h = dot(q0, gAxis);
  float rr = length(q0 - gAxis * h) - 0.55;
  float ring = exp(-(rr * rr + h * h) * 20.0);
  // Searching: one clump roaming the glass
  vec3 dq = q0 - gSeek;
  float clump = exp(-dot(dq, dq) * 12.0);
  // Creating: a level rising from the bottom, with a bright sheet on its surface
  float below = 1.0 - smoothstep(gFill - 0.06, gFill + 0.06, q0.y);
  float sheet = exp(-pow((q0.y - gFill) * 9.0, 2.0));
  float fill = (below + 1.4 * sheet) * (1.0 - gClear);
  // Speaking: shells of smoke pushed outward
  float shells = 0.2 + 1.3 * pow(0.5 + 0.5 * sin(r0 * 13.0 - uOut * TAU), 3.0);

  float mask = uIdle + uListen * knot * 1.8 + uThink * ring * 2.6 + uSearch * (0.12 + clump * 2.2) + uCreate * fill + uSpeak * shells;
  // The ring also carries a thin haze of its own, so it reads as one band
  return dens * mask + uThink * ring * 0.1;
}

void main() {
  float res = min(uResolution.x, uResolution.y);
  vec2 p = (gl_FragCoord.xy * 2.0 - uResolution) / res;
  float px = 2.0 / res;
  vec2 uv = p / R;
  float r = length(uv);
  float aa = px / R;
  float edge = 1.0 - smoothstep(1.0 - aa, 1.0 + aa, r);
  if (edge <= 0.0) {
    gl_FragColor = vec4(0.0);
    return;
  }

  // Where the search clump is, the thinking ring's axis and the creating fill level
  gSeek = vec3(0.45 * sin(uClock * 1.6), 0.38 * sin(uClock * 1.15 + 1.0), 0.3 * cos(uClock * 1.3));
  gAxis = normalize(vec3(0.25, 0.85, 0.45));
  gFill = mix(-1.0, 1.0, smoothstep(0.0, 0.5, uBuild));
  gClear = smoothstep(0.74, 0.92, uBuild);

  vec3 n = vec3(uv, sqrt(max(0.0, 1.0 - r * r)));
  vec3 rd = vec3(0.0, 0.0, -1.0);
  vec3 L = normalize(vec3(-0.55, 0.65, 0.55));

  // Refract in and march the chord through the smoke, front to back
  vec3 dir = refract(rd, n, 1.0 / 1.45);
  float chord = max(-2.0 * dot(n, dir), 0.0);
  float stepLen = chord / float(STEPS);
  float gain = 2.3 * (0.7 + 0.6 * uLevel + 0.15 * uSpeak + 0.2 * uThink);
  vec3 glow = vec3(0.0);
  float trans = 1.0;
  for (int i = 0; i < STEPS; i++) {
    vec3 q = n + dir * (stepLen * (float(i) + 0.5));
    float d = smoke(q) * (1.0 - smoothstep(0.35, 0.95, length(q)));
    float lit = 0.45 + 0.55 * clamp(dot(q, L) * 0.8 + 0.5, 0.0, 1.0);
    vec3 emit = mix(uMid * 0.8, uLight, clamp(d * 1.3, 0.0, 1.0)) * lit + uLight * pow(d, 5.0) * 1.2;
    glow += trans * emit * d * stepLen * gain;
    trans *= exp(-d * stepLen * 2.2);
  }

  // Dark tinted glass behind the smoke, deepening toward the rim
  float fres = pow(1.0 - n.z, 3.0);
  vec3 col = uDark * (0.22 + 0.12 * n.y) * mix(1.0, 0.5, smoothstep(0.7, 1.0, r));
  col = col * trans + glow;

  // Caustic crescent opposite the light, where the sphere focuses it
  vec2 ld = normalize(L.xy);
  float opposite = max(dot(uv / max(r, 1e-4), -ld), 0.0);
  float caustic = pow(opposite, 5.0) * smoothstep(0.55, 0.9, r) * (1.0 - smoothstep(0.9, 0.99, r));
  col += uLight * caustic * (0.35 + 0.35 * uLevel);

  // Fresnel rim and a soft reflection of the sky
  vec3 refl = reflect(rd, n);
  col += uLight * fres * (0.35 + 0.35 * smoothstep(0.0, 0.8, refl.y));

  // Crisp window highlight, top left
  vec2 h = uv - vec2(-0.36, 0.43);
  h = vec2(0.82 * h.x + 0.57 * h.y, -0.57 * h.x + 0.82 * h.y);
  float e = length(h / vec2(0.27, 0.13));
  float ea = aa / 0.13 * 1.2;
  col += uLight * (1.0 - smoothstep(1.0 - ea, 1.0 + ea, e)) * (0.16 + 0.55 * smoothstep(-0.3, 0.7, h.y / 0.13));

  // Pinpoint specular from the key light
  col += uLight * pow(max(dot(refl, L), 0.0), 300.0) * 0.6;

  float alpha = mix(0.9, 1.0, fres) * edge;
  col = clamp(col, 0.0, 1.0);
  gl_FragColor = vec4(col * alpha, alpha);
}
`;

export function OrbGlass({ state = "idle", level, size = 120, className }: OrbGlassProps) {
  const m = useMotion();
  const reduce = m.reduce;
  const sim = useRef({
    clock: STILL.clock,
    time: STILL.time,
    rin: STILL.rings,
    rout: STILL.rings,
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
  const orbScale = useTransform(smoothLevel, [0, 1], [1, 1.04]);

  const { ref, ready, invalidate } = useShader({
    fragment: FRAGMENT,
    transparent: true,
    // ~120 noise lookups per pixel inside the sphere: cap the pixel ratio
    maxDpr: 1.5,
    colors: { uDark: "--orb-1", uMid: "--orb-2", uLight: "--orb-3" },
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
          uClock: STILL.clock,
          uIn: STILL.rings,
          uOut: STILL.rings,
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
      // Creating starts from empty glass each time it comes in
      if (create && s.create < 0.02) s.build = 0;
      s.idle += (idle - s.idle) * ease;
      s.listen += (listen - s.listen) * ease;
      s.think += (think - s.think) * ease;
      s.search += (search - s.search) * ease;
      s.create += (create - s.create) * ease;
      s.speak += (speak - s.speak) * ease;
      s.build = (s.build + dt / BUILD) % 1;

      // The voice stirs the smoke: louder swirls faster
      const lvl = Math.max(0, smoothLevel.get());
      s.time += (s.speed + 0.9 * lvl) * dt;
      // Inflow runs only while listening shows (it is not periodic); shells move out with the voice
      s.rin += (0.35 + 0.4 * lvl) * s.listen * dt;
      s.rout = (s.rout + (0.4 + 0.7 * lvl) * dt) % 1;

      const ms = s.clock * 1000;
      const wobble = Math.abs(Math.sin(ms / 140) * Math.sin(ms / 53 + 1));
      const breathing = 0.08 * (0.5 + 0.5 * Math.sin(ms / 900));
      rawLevel.set(level ?? (state === "speaking" ? 0.2 + 0.8 * wobble : state === "listening" ? 0.1 + 0.35 * wobble : breathing));

      return {
        uT: s.time,
        uClock: s.clock,
        uIn: s.rin,
        uOut: s.rout,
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
      <motion.div className="absolute inset-0" style={{ scale: orbScale }}>
        {/* Static fallback until (or unless) WebGL paints */}
        <div
          aria-hidden
          className={cn("absolute inset-[1.5%] rounded-full transition-opacity duration-(--motion-duration-slow) ease-out", ready && "opacity-0")}
          style={{ background: "radial-gradient(circle at 34% 28%, var(--orb-2), var(--orb-1) 50%, var(--orb-shade) 100%)" }}
        />
        <div ref={ref} aria-hidden className="absolute -inset-[20%]" />
      </motion.div>
    </div>
  );
}
