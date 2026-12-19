"use client";

import { useMotionValue, useSpring } from "motion/react";
import { useEffect, useRef } from "react";
import { useMotion } from "@/lib/motion";
import { cn } from "@/lib/utils";
import { useShader } from "@/lib/webgl";

export type OrbParticlesState = "idle" | "listening" | "thinking" | "searching" | "creating" | "speaking";

export type OrbParticlesProps = {
  /**
   * What the assistant is doing. Each state is its own motion, and changes blend:
   * idle (Ready) turns slowly; listening draws the cloud in, with thin rings sliding
   * from the rim to the centre; thinking dims the cloud under two crossing rings of
   * light that circle it; searching sends a bright magnifying spot roaming over it;
   * creating assembles the sphere dot by dot from the bottom up, holds, and resets;
   * speaking pushes rings out from the centre that bulge the edge with the voice.
   * @default "idle"
   */
  state?: OrbParticlesState;
  /** Live audio level from 0 to 1. Omit it to use a simulated level. */
  level?: number;
  /** Diameter of the sphere in px, or any CSS length such as "100%". */
  size?: number | string;
  className?: string;
};

// How fast the sphere turns and its surface churns, per state
const SPEED: Record<OrbParticlesState, number> = {
  idle: 0.45,
  listening: 0.55,
  thinking: 0.5,
  searching: 1.5,
  creating: 0.5,
  speaking: 1,
};

/** Seconds for one creating cycle: assemble, hold, dissolve. */
const BUILD = 4.6;

/** The frame shown under reduced motion: the sphere caught part-built, rings mid-way. */
const STILL = { time: 7, rings: 0.3, build: 0.3 };

/* A sphere of ~2,400 points on a spherical Fibonacci lattice, drawn
   analytically per pixel: find where the view ray meets the (displaced)
   sphere on the near and far side, look up the four nearest lattice
   points, and draw each as a round dot at its own projected position.
   Back-side dots are smaller and dimmer, so depth reads without blur.
   Each state shapes the same dots its own way, weighted so states blend:
   listening pulls the surface in under thin rings that slide to the centre,
   thinking dims the body under two crossing rings with comets circling them,
   searching roams a bright, bulging spot over the face, creating switches
   dots on from the bottom up (then off at random) and speaking sends rings
   out that push the edge. uIn / uOut / uBuild are phases kept on the CPU.
   The host is 1.4× the orb's box, so R = 0.7 ≈ the box edge. */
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
uniform float uIn;
uniform float uOut;
uniform float uBuild;
uniform vec3 uInk;

const float PI = 3.14159265;
const float TAU = 6.2831853;
const float PHI = 1.61803399;
const float N = 2400.0;
const float R = 0.66;

float cSpin;
float sSpin;
float cTilt;
float sTilt;
vec3 gRing1;
vec3 gRing2;
vec3 gSeek;
float gForm;
float gGone;

vec3 toObj(vec3 v) {
  v = vec3(v.x, cTilt * v.y + sTilt * v.z, -sTilt * v.y + cTilt * v.z);
  return vec3(cSpin * v.x - sSpin * v.z, v.y, sSpin * v.x + cSpin * v.z);
}

vec3 toView(vec3 o) {
  o = vec3(cSpin * o.x + sSpin * o.z, o.y, -sSpin * o.x + cSpin * o.z);
  return vec3(o.x, cTilt * o.y - sTilt * o.z, sTilt * o.y + cTilt * o.z);
}

float hash1(float n) {
  n = fract(n * 0.1031);
  n *= n + 33.33;
  n *= n + n;
  return fract(n);
}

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

// 0 at the centre of the face, 1 on the silhouette, up to 2 at the back
float fromCentre(vec3 v) {
  return acos(clamp(v.z, -1.0, 1.0)) / (PI * 0.5);
}

// Listening: thin rings that slide in from the rim and die out at the centre
float ringIn(float g) {
  return pow(0.5 + 0.5 * cos((g * 2.0 + uIn) * TAU), 5.0) * smoothstep(0.08, 0.7, g);
}

// Speaking: wide rings pushed out from the centre
float ringOut(float g) {
  return pow(0.5 + 0.5 * cos((g * 1.5 - uOut) * TAU), 3.0);
}

// Thinking: one great-circle ring (normal n) with a comet circling it
float orbit(vec3 v, vec3 n, float dir, float offset) {
  float d = dot(v, n);
  float band = exp(-d * d * 70.0);
  vec3 u = normalize(cross(n, vec3(0.0, 0.0, 1.0)));
  vec3 w = cross(n, u);
  float ang = atan(dot(v, w), dot(v, u));
  float behind = mod(uT * 2.0 + offset - ang * dir, TAU);
  return band * (0.5 + 1.4 * exp(-behind * 0.8));
}

// Searching: the roaming spot, as a 0–1 mask
float seek(vec3 v) {
  return smoothstep(0.8, 0.96, dot(v, gSeek));
}

// How far the surface is pushed out along object-space direction o
float lift(vec3 o) {
  vec3 v = toView(o);
  float n = noise(o * 2.2 + vec3(0.0, uT * 0.5, uT * 0.3)) * 0.7 + noise(o * 4.6 - vec3(uT * 0.7, 0.0, 0.0)) * 0.3;
  float amp = 0.015 + 0.025 * uListen + uLevel * (0.09 + 0.1 * uSpeak);
  // Listening: the whole cloud draws in, further as the voice gets louder
  float pull = uListen * (0.08 + 0.2 * uLevel);
  // Speaking: each outgoing ring lifts the surface as it passes, so the edge pulses out
  float push = uSpeak * (0.015 + 0.1 * uLevel) * ringOut(fromCentre(v));
  // Searching: a lens-like bulge under the spot
  float bulge = uSearch * 0.08 * smoothstep(0.7, 1.0, dot(v, gSeek));
  // Creating: one outward breath when the sphere completes
  float bloom = uCreate * 0.07 * smoothstep(0.42, 0.5, uBuild) * (1.0 - smoothstep(0.5, 0.72, uBuild));
  return R * (amp * n - pull + push + bulge + bloom);
}

// Near (side = 1) or far (side = -1) hit on the displaced sphere: a few
// fixed-point steps on the radius. Off the silhouette it clamps to the rim,
// which is fine because dots are measured in screen space afterwards.
vec4 surface(vec2 p, float side) {
  float r = R * 1.3;
  vec3 dir = vec3(0.0, 0.0, side);
  for (int k = 0; k < 3; k++) {
    dir = normalize(vec3(p, side * sqrt(max(r * r - dot(p, p), 0.0))));
    r = R + lift(toObj(dir));
  }
  dir = normalize(vec3(p, side * sqrt(max(r * r - dot(p, p), 0.0))));
  return vec4(dir, r);
}

// Coverage of the dots near the hit, on one hemisphere (side) only
float dots(vec2 p, vec4 hit, float side, float rd, float px) {
  vec3 o = toObj(hit.xyz);

  // Inverse spherical Fibonacci mapping (Keinert et al. 2015), pole along o.y
  vec3 q = o.xzy;
  float phi = min(atan(q.y, q.x), PI);
  float cosT = q.z;
  float k = max(2.0, floor(log(max(N * PI * sqrt(5.0) * (1.0 - cosT * cosT), 1e-6)) / log(PHI * PHI)));
  float fk = pow(PHI, k) / sqrt(5.0);
  float f0 = floor(fk + 0.5);
  float f1 = floor(fk * PHI + 0.5);
  float b00 = 2.0 * PI * (fract((f0 + 1.0) * (PHI - 1.0)) - (PHI - 1.0));
  float b01 = 2.0 * PI * (fract((f1 + 1.0) * (PHI - 1.0)) - (PHI - 1.0));
  float b10 = -2.0 * f0 / N;
  float b11 = -2.0 * f1 / N;
  float det = b00 * b11 - b01 * b10;
  vec2 rhs = vec2(phi, cosT - (1.0 - 1.0 / N));
  vec2 c = floor(vec2(b11 * rhs.x - b01 * rhs.y, -b10 * rhs.x + b00 * rhs.y) / det);

  float best = 0.0;
  for (int s = 0; s < 4; s++) {
    vec2 uv = c + vec2(mod(float(s), 2.0), floor(float(s) * 0.5));
    float z = b10 * uv.x + b11 * uv.y + (1.0 - 1.0 / N);
    z = clamp(z, -1.0, 1.0) * 2.0 - z;
    float i = clamp(floor(N * 0.5 - z * N * 0.5), 0.0, N - 1.0);
    float ph = 2.0 * PI * fract(i * (PHI - 1.0));
    float ct = 1.0 - (2.0 * i + 1.0) / N;
    float st = sqrt(max(0.0, 1.0 - ct * ct));
    vec3 d = vec3(cos(ph) * st, ct, sin(ph) * st);
    vec3 v = toView(d);

    // Each dot belongs to exactly one pass, so none is drawn twice
    float mine = step(0.0, v.z * side);
    vec2 at = v.xy * hit.w;
    float rnd = hash1(i + 7.0);
    float depth = smoothstep(-0.6, 0.75, v.z);
    float g = fromCentre(v);

    // Per-state shaping: shade scales the dot's own light, glow adds to it, grow scales its size
    float shade = 1.0;
    float glow = 0.0;
    float grow = 1.0;

    float rin = ringIn(g);
    shade *= mix(1.0, 0.22 + 1.9 * rin, uListen);
    grow *= 1.0 + 0.4 * uListen * rin;

    float rout = ringOut(g);
    shade *= mix(1.0, 0.4 + (0.8 + 0.8 * uLevel) * rout, uSpeak);
    grow *= 1.0 + 0.45 * uSpeak * rout * uLevel;

    float orb = max(orbit(v, gRing1, 1.0, 0.0), orbit(v, gRing2, -1.0, 2.6));
    shade *= 1.0 - 0.8 * uThink;
    glow += uThink * orb;
    grow *= 1.0 + 0.4 * uThink * min(orb, 1.0);

    float spot = seek(v);
    shade *= 1.0 - 0.7 * uSearch * (1.0 - spot);
    glow += uSearch * spot * 0.7;
    grow *= 1.0 + 0.55 * uSearch * spot;

    // Creating: dots switch on from the bottom up (a bright pop as each lands), then off at random
    float order = 0.78 * (0.5 + 0.5 * ct) + 0.22 * hash1(i + 3.0);
    float on = smoothstep(order, order + 0.08, gForm);
    float off = smoothstep(rnd * 0.92, rnd * 0.92 + 0.08, gGone);
    float pop = on * (1.0 - on) * 4.0;
    float vis = on * (1.0 - off);
    shade *= mix(1.0, vis * (1.0 + 1.6 * pop), uCreate);
    grow *= mix(1.0, vis * (1.0 + 0.7 * pop), uCreate);

    // Far dots are smaller and dimmer; dots pushed outward catch more light
    float size = rd * (0.7 + 0.55 * rnd) * mix(0.6, 1.0, depth) * grow;
    float cov = 1.0 - smoothstep(size - px, size + px, length(p - at));
    float lit = mix(0.16, 1.0, depth) * (0.5 + 0.5 * rnd) * (1.0 + 2.5 * (hit.w / R - 1.0));
    lit = max(lit, 0.0) * shade + glow * mix(0.25, 1.0, depth) * (0.6 + 0.4 * rnd);

    best = max(best, cov * lit * mine);
  }
  return best;
}

void main() {
  float res = min(uResolution.x, uResolution.y);
  vec2 p = (gl_FragCoord.xy * 2.0 - uResolution) / res;
  float px = 2.0 / res;
  float r = length(p);
  if (r > R * 1.38) {
    gl_FragColor = vec4(0.0);
    return;
  }

  // Searching also tips the sphere up and down, as if looking around
  float spin = uT * 0.22;
  float tilt = 0.42 + 0.06 * sin(uT * 0.17) + 0.22 * uSearch * sin(uT * 0.6);
  cSpin = cos(spin);
  sSpin = sin(spin);
  cTilt = cos(tilt);
  sTilt = sin(tilt);

  // Thinking rings precess in opposite directions; the search spot roams the face
  float tb = uT * 0.3;
  gRing1 = normalize(vec3(cos(tb), sin(tb), 0.45));
  gRing2 = normalize(vec3(cos(1.9 - tb * 0.8), sin(1.9 - tb * 0.8), -0.45));
  gSeek = normalize(vec3(0.62 * sin(uT * 1.25), 0.5 * sin(uT * 0.83 + 1.3), 0.62));
  gForm = smoothstep(0.0, 0.48, uBuild) * 1.1;
  gGone = smoothstep(0.72, 0.92, uBuild) * 1.02;

  // Dot radius from the lattice spacing, never thinner than a pixel
  float rd = max(R * sqrt(4.0 * PI / N) * 0.2, px * 0.75);

  float front = dots(p, surface(p, 1.0), 1.0, rd, px);
  float back = dots(p, surface(p, -1.0), -1.0, rd, px);

  // A faint inner haze gives the cloud a body (it fills in as the sphere is built)
  float built = mix(1.0, min(gForm, 1.0) * (1.0 - gGone), uCreate);
  float haze = (0.03 + 0.04 * uLevel) * (1.0 - smoothstep(0.0, R, r)) * built;

  float a = clamp(front + back * (1.0 - front) + haze, 0.0, 1.0);
  gl_FragColor = vec4(uInk * a, a);
}
`;

export function OrbParticles({ state = "idle", level, size = 120, className }: OrbParticlesProps) {
  const m = useMotion();
  const reduce = m.reduce;
  const sim = useRef({
    clock: 0,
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
    colors: { uInk: "--text-primary" },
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

      // State weights ease toward the new state, so one motion hands over to the next
      const dt = delta / m.scale;
      const ease = 1 - Math.exp(-dt * 2.5);
      s.clock += dt;
      s.speed += (SPEED[state] - s.speed) * ease;
      // Creating starts from an empty sphere each time it comes in
      if (create && s.create < 0.02) s.build = 0;
      s.listen += (listen - s.listen) * ease;
      s.think += (think - s.think) * ease;
      s.search += (search - s.search) * ease;
      s.create += (create - s.create) * ease;
      s.speak += (speak - s.speak) * ease;
      s.time += s.speed * dt;
      s.build = (s.build + dt / BUILD) % 1;

      // Ring phases: in faster while the voice is louder, out faster with louder speech
      const lvl = Math.max(0, smoothLevel.get());
      s.rin = (s.rin + (0.55 + 0.6 * lvl) * dt) % 1;
      s.rout = (s.rout + (0.45 + 0.7 * lvl) * dt) % 1;

      const ms = s.clock * 1000;
      const wobble = Math.abs(Math.sin(ms / 140) * Math.sin(ms / 53 + 1));
      const breathing = 0.08 * (0.5 + 0.5 * Math.sin(ms / 900));
      rawLevel.set(level ?? (state === "speaking" ? 0.2 + 0.8 * wobble : state === "listening" ? 0.1 + 0.35 * wobble : breathing));

      return {
        uT: s.time,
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
        className={cn("absolute inset-[4%] rounded-full opacity-40 transition-opacity duration-(--motion-duration-slow) ease-out", ready && "opacity-0")}
        style={{ background: "radial-gradient(circle, transparent 55%, var(--orb-2) 100%)" }}
      />
      <div ref={ref} aria-hidden className="absolute -inset-[20%]" />
    </div>
  );
}
