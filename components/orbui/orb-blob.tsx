"use client";

import { useMotionValue, useSpring } from "motion/react";
import { useEffect, useRef } from "react";
import { useMotion } from "@/lib/motion";
import { cn } from "@/lib/utils";
import { useShader } from "@/lib/webgl";

export type OrbBlobState = "idle" | "listening" | "thinking" | "searching" | "creating" | "speaking";

export type OrbBlobProps = {
  /**
   * What the assistant is doing. Each state reshapes the liquid its own way, and
   * changes blend: idle (Ready) wobbles gently; listening sinks a dimple into the
   * front that deepens with the voice; thinking splits it into three lobes circling
   * a smaller core; searching pushes out one bump that roams round the surface;
   * creating gathers droplets in from outside until the sphere is whole, holds, and
   * resets; speaking sends ripples out across the face and swells with the voice.
   * @default "idle"
   */
  state?: OrbBlobState;
  /** Live audio level from 0 to 1. Omit it to use a simulated level. */
  level?: number;
  /** Diameter of the blob at rest in px, or any CSS length such as "100%". */
  size?: number | string;
  className?: string;
};

// How fast the liquid morphs, per state
const SPEED: Record<OrbBlobState, number> = {
  idle: 0.4,
  listening: 0.5,
  thinking: 0.9,
  searching: 0.8,
  creating: 0.5,
  speaking: 1.15,
};

/** Seconds for one creating cycle: gather, hold, reset. */
const BUILD = 4.6;

/** The frame shown under reduced motion. */
const STILL = { time: 7, clock: 2, rings: 0.3, build: 0.22 };

/* A raymarched blob of dark liquid metal. A core sphere and three
   lobes are smooth-unioned; at rest the lobes hide inside the core,
   and while thinking the core shrinks and the lobes drift out to orbit,
   pinching the surface into a slowly turning trefoil. Listening presses
   a dimple into the front, searching pushes one roaming bump out of the
   core, creating flies five droplets in to build the sphere up, and
   speaking runs ripples outward across the face. Layered sines
   (smooth and cheap) wobble the surface, harder with the voice.
   Shading: near-black base, a studio environment of soft bands
   reflected in it, a fresnel rim and one crisp key highlight. */
const FRAGMENT = `
precision highp float;
uniform vec2 uResolution;
uniform float uT;
uniform float uLevel;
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

const float CAM = 2.8;
const float BOUND = 1.1;
const float EPS = 0.0008;
const float TAU = 6.2831853;

vec3 gSeek;
float gCore;

float smin(float a, float b, float k) {
  float h = max(k - abs(a - b), 0.0) / k;
  return min(a, b) - h * h * k * 0.25;
}

float map(vec3 p) {
  float t = uT;
  float swell = 1.0 + 0.07 * uLevel + 0.08 * uLevel * uSpeak;
  float core = 0.64 * swell * (1.0 - 0.45 * uThink) * (1.0 - 0.1 * uListen) * mix(1.0, gCore, uCreate);
  float d = length(p) - core;

  // Thinking: three lobes drift out and circle the core
  for (int i = 0; i < 3; i++) {
    float a = t * 1.1 + float(i) * 2.0944;
    vec3 c = vec3(cos(a), sin(a) * 0.42, sin(a) * 0.9) * (0.45 * uThink);
    d = smin(d, length(p - c) - 0.36 * swell, 0.3);
  }

  // Searching: one bump pushes out and roams the surface, like a head turning to look
  d = smin(d, length(p - gSeek * (0.56 * uSearch)) - 0.32 * min(uSearch * 3.0, 1.0), 0.25);

  // Creating: five droplets fly in one after another and merge into the core
  if (uCreate > 0.001) {
    for (int i = 0; i < 5; i++) {
      float fi = float(i);
      float start = 0.04 + fi * 0.08;
      float k = smoothstep(start, start + 0.16, uBuild);
      float born = smoothstep(start - 0.05, start, uBuild);
      vec3 dir = normalize(vec3(cos(fi * 2.4 + 0.6), sin(fi * 1.9 + 0.3) * 0.8, 0.45 + 0.4 * cos(fi * 3.1)));
      d = smin(d, length(p - dir * mix(0.92, 0.0, k)) - 0.16 * born * uCreate, 0.22);
    }
  }

  float amp = 0.02 + 0.015 * uListen + uLevel * (0.025 + 0.035 * uSpeak);
  float w = sin(p.x * 2.6 + t * 1.6) * sin(p.y * 2.3 - t * 1.3) * sin(p.z * 2.5 + t * 1.1);
  w += 0.55 * sin(p.x * 4.3 - p.y * 1.9 + t * 2.3) * sin(p.z * 4.1 + p.y * 1.5 - t * 1.9);
  d -= amp * w * 1.6;

  float rho = length(p.xy);
  float face = smoothstep(-0.1, 0.5, p.z);
  // Listening: a dimple sinks into the front, deeper with the voice, with fine rings drawn into it
  d += uListen * face * ((0.16 + 0.24 * uLevel) * exp(-rho * rho * 7.0) + 0.012 * sin(rho * 18.0 + uIn * TAU));
  // Speaking: ripples run out from the front over the whole body, so the edge pulses as each one passes
  float th = acos(clamp(p.z / max(length(p), 1e-3), -1.0, 1.0));
  d -= uSpeak * smoothstep(0.1, 0.45, th) * (0.015 + 0.05 * uLevel) * sin(th * 7.0 - uOut * TAU);
  return d;
}

vec3 normalAt(vec3 p) {
  const vec2 e = vec2(0.0015, -0.0015);
  return normalize(e.xyy * map(p + e.xyy) + e.yyx * map(p + e.yyx) + e.yxy * map(p + e.yxy) + e.xxx * map(p + e.xxx));
}

// A studio around the blob: overhead softbox, a tall strip on the left,
// a cool rim strip behind on the right, and a thin horizon line
float studio(vec3 r) {
  float e = smoothstep(0.35, 0.85, r.y) * (0.7 + 0.3 * smoothstep(0.7, 0.0, abs(r.x)));
  e += 0.8 * exp(-pow((r.x + 0.62) * 5.0, 2.0)) * smoothstep(-0.35, 0.25, r.y) * smoothstep(-0.2, 0.4, r.z);
  e += 0.55 * exp(-pow((r.x - 0.75) * 4.0, 2.0)) * smoothstep(0.2, -0.5, r.z);
  e += 0.3 * exp(-r.y * r.y * 220.0);
  e += 0.06 * smoothstep(-0.2, -0.8, r.y);
  return e;
}

void main() {
  float res = min(uResolution.x, uResolution.y);
  vec2 p = (gl_FragCoord.xy * 2.0 - uResolution) / res;
  float px = 2.0 / res;

  // The search bump's heading and, while creating, how much of the core has gathered
  gSeek = normalize(vec3(sin(uClock * 1.5), 0.65 * sin(uClock * 1.05 + 1.0), 0.5 + 0.35 * cos(uClock * 0.8)));
  gCore = mix(mix(0.55, 1.0, smoothstep(0.1, 0.5, uBuild)), 0.55, smoothstep(0.75, 0.95, uBuild));

  vec3 ro = vec3(0.0, 0.0, CAM);
  vec3 rd = normalize(vec3(p, -CAM));

  // Only march inside the bounding sphere
  float b = dot(ro, rd);
  float disc = b * b - (dot(ro, ro) - BOUND * BOUND);
  if (disc < 0.0) {
    gl_FragColor = vec4(0.0);
    return;
  }
  float t = -b - sqrt(disc);
  float tEnd = -b + sqrt(disc);

  // Track the closest approach too: it gives anti-aliased silhouettes
  float dMin = 1e3;
  float tMin = t;
  for (int i = 0; i < 44; i++) {
    float d = map(ro + rd * t);
    if (d < dMin) {
      dMin = d;
      tMin = t;
    }
    if (d < EPS || t > tEnd) break;
    t += d * 0.6;
  }

  float alpha = 1.0 - smoothstep(EPS, EPS + px * 1.5, dMin);
  if (alpha <= 0.0) {
    gl_FragColor = vec4(0.0);
    return;
  }

  vec3 pos = ro + rd * tMin;
  vec3 n = normalAt(pos);
  vec3 v = -rd;
  float fres = pow(1.0 - clamp(dot(n, v), 0.0, 1.0), 3.0);
  vec3 r = reflect(rd, n);
  vec3 L = normalize(vec3(-0.5, 0.75, 0.55));

  // Dark metal: weak reflection face-on, a mirror at grazing angles
  float env = studio(r) * (1.0 + 0.3 * uLevel);
  vec3 envCol = mix(uMid * 0.55, uLight, clamp(env, 0.0, 1.0));
  vec3 col = uDark * 0.32;
  col += uMid * 0.1 * max(dot(n, L), 0.0);
  col += envCol * env * mix(0.3, 1.0, fres);
  col += uLight * fres * 0.16;
  col += uLight * pow(max(dot(r, L), 0.0), 90.0) * 1.3;

  col = clamp(col, 0.0, 1.0);
  gl_FragColor = vec4(col * alpha, alpha);
}
`;

export function OrbBlob({ state = "idle", level, size = 120, className }: OrbBlobProps) {
  const m = useMotion();
  const reduce = m.reduce;
  const sim = useRef({
    clock: STILL.clock,
    time: STILL.time,
    rin: STILL.rings,
    rout: STILL.rings,
    build: 0,
    speed: SPEED[state],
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
    colors: { uDark: "--orb-1", uMid: "--orb-2", uLight: "--orb-3" },
    uniforms: ({ delta }) => {
      const s = sim.current;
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
          uListen: listen,
          uThink: think,
          uSearch: search,
          uCreate: create,
          uSpeak: speak,
        };
      }

      const dt = delta / m.scale;
      // Lobes separate a little slower than the rest eases, so the pinch reads
      const ease = 1 - Math.exp(-dt * 2.5);
      s.clock += dt;
      s.speed += (SPEED[state] - s.speed) * ease;
      // Creating starts from a small core each time it comes in
      if (create && s.create < 0.02) s.build = 0;
      s.listen += (listen - s.listen) * ease;
      s.think += (think - s.think) * (1 - Math.exp(-dt * 1.8));
      s.search += (search - s.search) * ease;
      s.create += (create - s.create) * ease;
      s.speak += (speak - s.speak) * ease;
      s.build = (s.build + dt / BUILD) % 1;

      const lvl = Math.max(0, smoothLevel.get());
      // Louder speech also churns faster
      s.time += (s.speed + 0.6 * s.speak * lvl) * dt;
      s.rin = (s.rin + (0.5 + 0.5 * lvl) * dt) % 1;
      s.rout = (s.rout + (0.6 + 0.9 * lvl) * dt) % 1;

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
      {/* Static fallback until (or unless) WebGL paints */}
      <div
        aria-hidden
        className={cn("absolute inset-[4%] rounded-full transition-opacity duration-(--motion-duration-slow) ease-out", ready && "opacity-0")}
        style={{ background: "radial-gradient(circle at 34% 28%, var(--orb-2), var(--orb-1) 50%, var(--orb-shade) 100%)" }}
      />
      <div ref={ref} aria-hidden className="absolute -inset-[20%]" />
    </div>
  );
}
