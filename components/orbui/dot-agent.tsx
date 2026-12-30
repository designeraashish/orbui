"use client";

import { useEffect, useRef, type RefObject } from "react";
import { motionSpec, useMotion } from "@/lib/motion";
import { cn } from "@/lib/utils";
import { cssColor } from "@/lib/webgl";

export type DotAgentState = "idle" | "listening" | "thinking" | "searching" | "creating" | "speaking";

/** Every state in order, with a label you can show beside it. */
export const dotAgentStates: { state: DotAgentState; label: string }[] = [
  { state: "idle", label: "Ready" },
  { state: "listening", label: "Listening" },
  { state: "thinking", label: "Thinking" },
  { state: "searching", label: "Searching" },
  { state: "creating", label: "Creating" },
  { state: "speaking", label: "Speaking" },
];

export type DotShape = "round" | "square" | "plus";

export type DotAgentProps = {
  /** What the agent is doing. Change it and the dots flow into the new shape. */
  state?: DotAgentState;
  /** Voice level from 0 to 1, or a ref holding one that you write each frame. Omit it to use a simulated voice. */
  level?: number | RefObject<number | null>;
  /** A picture the dots become while creating, cropped to 3:4. Same-origin or CORS-enabled. Without one they form a rippling sheet. */
  image?: string;
  /** Size in px, or any CSS width such as "100%". It stays square. */
  size?: number | string;
  /** Number of dots. Left out, it follows the size: about 5,000 at 80px, up to 38,000 from 640px. */
  dots?: number;
  /** Scales every dot. 1 is the designed size, where the picture's dots just touch; above it they grow more gently in the picture. */
  dotSize?: number;
  /** What each dot looks like. */
  shape?: DotShape;
  /** Any CSS color, or several to blend from the top down; with three or more the gradient also turns slowly. The picture is tinted to match. Left out, dots use the text color and the picture keeps its own colors. */
  color?: string | string[];
  /** How loosely the dots hold their shape, from 0 (crisp) to 1 (a haze). */
  drift?: number;
  /** How far the dots have let go, from 0 (holding their shape) to 1 (gone). Give it a ref and write scroll progress into it, and the agent drifts after a reader who scrolls on and gathers when they come back. */
  away?: number | RefObject<number | null>;
  /** How fast everything moves. 1 is the designed speed. */
  speed?: number;
  /** Dots part around the mouse, and dragging turns the shape. */
  interactive?: boolean;
  className?: string;
};

/* One cloud of dots, drawn as WebGL points. Every shape is computed in the
   vertex shader and blended by weight, so a new state picks the dots up from
   wherever they are, mid-morph or not. Dots draw in the theme ink unless you
   give them a colour; then the only other one is the picture it makes. The host holds a WebGL context
   only while it is on or near the screen. */

const STATES = dotAgentStates.map((s) => s.state);
const SHAPES: DotShape[] = ["round", "square", "plus"];

/** The canvas is this much larger than its box, so dots that fly out are never cut off. */
const OVERSCAN = 1.4;

const VERTEX = `
precision highp float;
attribute vec3 aDir;
attribute vec4 aSeed;
attribute vec2 aUv;
attribute vec3 aCol;
uniform float uT;
uniform vec3 uWa;      // idle, listening, thinking
uniform vec3 uWb;      // searching, creating, speaking
uniform float uLevel;
uniform float uSpin;
uniform vec2 uTilt;
uniform vec2 uPointer;
uniform float uPush;
uniform vec3 uTap;
uniform float uPx;     // device pixels per unit
uniform float uDot, uSize;    // image dot spacing, in units
uniform vec3 uInk[5];      // five even stops, top to bottom
uniform float uTurn;       // 1 when the gradient turns
uniform float uTint;       // 1 when the picture takes the dots' colour
uniform float uDrift;
uniform float uAway;       // 0 holding together, 1 gone
uniform float uLight;
uniform float uPicture; // 1 once the picture has loaded
varying vec4 vColor;
varying float vSize;

const float TAU = 6.2831853;

// A repeatable random number from a whole one
vec4 hash(float k) { return fract(sin(k * vec4(12.9898, 78.233, 39.425, 93.989)) * 43758.5453); }

mat2 rot(float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }

void main() {
  vec3 L = normalize(vec3(-0.5, 0.7, 0.65));
  vec3 n = aDir;
  n.xz = rot(uSpin) * n.xz;
  float shell = 1.0 - 0.16 * aSeed.x * aSeed.x * aSeed.x;
  float facing = n.z * 0.5 + 0.5;
  float lit = 0.5 + 0.5 * dot(n, L);

  // Idle: a halo of dust turning slowly round a dark middle. Three soft arcs run through it, grains grow
  // toward the outside, and the light travels round
  vec4 die = fract(aSeed * vec4(157.31, 211.17, 97.73, 131.9) + aSeed.wzxy * vec4(3.7, 5.1, 7.3, 2.9));
  float inArc = step(die.x, 0.39);
  float which = min(floor(die.x / 0.13), 2.0);
  float bell = (die.z + die.w + fract(aSeed.x * 61.7 + aSeed.z) - 1.5) * 0.75;
  float dust = 0.27 + 0.74 * pow(die.z, 1.1) + 0.09 * bell;
  float arcs = 0.37 + 0.065 * which + 0.03 * which * which + bell * (0.032 + 0.030 * which);
  float r0 = mix(dust, arcs, inArc) * (1.0 + 0.02 * sin(uT * 0.8 - dust * 3.0));
  float a = die.y * TAU + uT * 0.1 / (0.35 + r0 * r0);
  float side = cos(a - 0.35 - 0.5 * sin(uT * 0.23));
  // The arcs are not quite centred, so they open on one side and gather on the other
  r0 += inArc * ((which - 1.0) * 0.022 * side + 0.012 * sin(a * 2.0 + uT * 0.35 + which * 1.4));
  r0 += .054*sin(3.*a+uT*.7)*sin(r0*7.-uT);
  vec3 p0 = vec3(cos(a) * r0, sin(a) * r0, (die.w - 0.5) * 0.22 * r0 + 0.05 * sin(a * 2.0 + uT * 0.3)) * 0.85;
  p0.yz = rot(0.16) * p0.yz;
  float glow = smoothstep(-1.0, 1.0, side);
  float outer = smoothstep(0.44, 1.0, r0);
  float a0 = mix(0.14 + 0.24 * glow + 0.8 * outer * outer * die.w, 0.12 + (0.62 + 0.16 * which) * glow * glow, inArc);
  a0 *= smoothstep(0.24, 0.39, r0) * (1.0 - smoothstep(0.80, 1.14, r0 + 0.3 * (fract(die.x * 53.0) - 0.5)));
  float g0 = mix(0.0058, 0.0138, outer * outer) * (0.6 + 0.75 * die.w * die.w) * (1.0 + 0.12 * inArc * which);

  // Listening: the voice lands on the front and rings outward
  float ang = acos(clamp(n.z, -1.0, 1.0));
  float ring = sin(ang * 15.0 - uT * 6.0);
  float amp = (0.018 + 0.15 * uLevel) * exp(-ang * 0.75);
  vec3 p1 = n * (0.76 + 0.08 * uLevel + amp * ring) * shell;
  float a1 = mix(0.05, 0.18 + 0.82 * smoothstep(-0.5, 0.9, ring), smoothstep(0.15, 0.9, facing));

  // Thinking: loose thoughts spiral in and gather into one idea, which swells a little as they land
  float life = fract(aSeed.x - uT * 0.06);
  float r2 = 0.215 + 0.74 * pow(life, 0.85);
  // Most dots keep close to an arm; a few drift between them
  float stray = (aSeed.z + aSeed.w - 1.0);
  stray = stray * abs(stray) * 1.9;
  float arm = floor(aSeed.y * 3.0) / 3.0 * TAU;
  float th = arm + 3.3 * log(r2) + uT * 0.5 + stray;
  float wave = 0.07 * sin(th * 2.0 - r2 * 5.0 + uT * 0.8) * life;
  vec3 p2 = vec3(cos(th) * r2, wave + stray * 0.10 * (1.3 - r2), sin(th) * r2);
  p2.yz = rot(-0.88) * p2.yz;
  p2.xy = rot(0.28) * p2.xy;
  float glint = pow(0.5 + 0.5 * sin(th * 1.0 + log(r2) * 5.0 + uT * 2.6), 10.0);
  float a2 = (mix(0.62, 0.16, smoothstep(0.12, 1.0, r2)) + 0.4 * glint) * smoothstep(1.0, 0.8, life) * smoothstep(0.0, 0.05, life);
  float idea = step(0.84, fract(aSeed.w * 13.0));
  vec3 ball = n * 0.165 * (1.0 + 0.07 * sin(uT * 2.1));
  p2 = mix(p2, ball, idea);
  a2 = mix(a2, mix(0.0, 0.22 + 0.78 * smoothstep(0.35, 0.95, lit), smoothstep(0.4, 0.6, facing)), idea);
  // Fine grain: the idea is packed tight, and thoughts are smallest far out
  float grain = mix(mix(1.0, 0.72, smoothstep(0.2, 0.95, r2)), 0.62, idea);

  // Searching: lines of beads curl out of a knot. Half of them gather into a beam that sweeps round, and a
  // few bright trails run ahead to look somewhere new
  vec4 k = hash(floor(aSeed.x * 340.0) + 1.0);
  float inBeam = step(k.x, 0.46);
  float fan = (k.y + fract(k.y * 37.0) + fract(k.y * 91.0) - 1.5) * 0.62;
  float aim = uT * 0.3;
  float bead = fract(floor(aSeed.y * 90.0) / 90.0 + k.z + uT * mix(0.03, 0.055, inBeam) * (0.6 + 0.8 * k.w));
  float r3 = 1.22 * pow(bead, mix(2.0, 1.55, inBeam));
  float wrap = 5.2 * (0.35 + 0.65 * k.w) * exp(-r3 * 2.6);
  float way = aim + mix(k.y * TAU - wrap, fan * (0.45 + 0.55 * r3) - wrap * 0.45 * (k.w - 0.3), inBeam);
  vec3 p3 = vec3(cos(way), sin(way), (k.w - 0.5) * mix(1.1, 0.5, inBeam)) * r3;
  p3 += 0.035 * sin(p3.yzx * 5.0 + k.zwx * 6.0 + uT * 0.4) * smoothstep(0.0, 0.2, r3) + (aSeed.xyz - 0.5).zxy * 0.05 * exp(-r3 * 14.0);
  float far = smoothstep(0.05, 1.05, r3);
  float a3 = (0.16 + 0.5 * exp(-r3 * 5.5) + mix(0.1, 0.34, inBeam) + 0.4 * k.z * k.z * far) * smoothstep(0.0, 0.10, bead) * (1.0 - smoothstep(0.80, 1.16, r3));
  float g3 = mix(0.0034, 0.01, far * (0.35 + 0.65 * k.z * k.z));
  // Six trails, and each one takes a new way out every time
  float trail = step(0.955, fract(aSeed.w * 37.0));
  float id = floor(aSeed.z * 6.0);
  float trip = uT * (0.13 + 0.06 * hash(id + 5.0).x) + hash(id + 5.0).y * 7.0;
  vec4 go = hash(id * 17.0 + floor(trip) + 9.0);
  float step3 = (floor(aSeed.y * 30.0) + 1.0) / 30.0;
  float out3 = 0.06 + 0.98 * pow(step3, 1.45);
  float turn = aim + go.x * TAU + (go.y - 0.5) * 7.0 * exp(-out3 * 1.7);
  float gone = fract(trip) * 1.9 - step3;
  float seen = smoothstep(0.0, 0.05, gone) * (1.0 - smoothstep(0.35, 0.85, gone));
  p3 = mix(p3, vec3(cos(turn), sin(turn), (go.z - 0.5) * 0.7) * out3, trail) * 0.86;
  a3 = mix(a3, seen, trail);
  g3 = mix(g3, mix(0.0046, 0.024, step3 * step3) * (0.5 + 0.5 * seen), trail);

  // Creating: every dot becomes one dot of a halftone picture, in the picture's own colour
  float lum = dot(aCol, vec3(0.299, 0.587, 0.114));
  vec3 p4 = vec3((aUv.x - 0.5) * 1.5, 1.0 - aUv.y * 2.0, (lum - 0.3) * 0.26) * 0.93;
  float cover = mix(smoothstep(0.02, 0.5, lum), 1.0 - 0.65 * lum, uLight);
  // No picture yet: a sheet of dots with ripples crossing it
  float swell = 0.5 + 0.5 * sin(length((aUv - vec2(0.3, 0.2)) * vec2(1.5, 2.0)) * 9.0 - uT * 2.4);
  cover = mix(0.06 + 0.5 * swell * swell, cover, uPicture);
  p4.z = mix(0.12 * swell, p4.z, uPicture);

  // Speaking: the voice bursts out of a core along fine threads, each with a bright tip. Louder reaches further
  float strand = floor(aSeed.x * 260.0);
  vec4 q = hash(strand + 31.0);
  vec4 q2 = hash(strand + 377.0);
  float up = q.x * 2.0 - 1.0;
  vec3 ray = vec3(sqrt(1.0 - up * up) * vec2(cos(q.y * TAU), sin(q.y * TAU)), up).xzy;
  ray = normalize(ray * vec3(1.0, 1.0, 0.75));
  float beat = 0.5 + 0.5 * sin(uT * (2.6 + 2.4 * q.w) + q.z * TAU);
  float reach = mix(0.34, 1.06, q.z) * (0.62 + 0.40 * uLevel * beat + 0.10 * uLevel);
  float tip = step(0.972, fract(aSeed.w * 41.0));
  float at5 = mix(pow(aSeed.y, 1.25), 1.0, tip);
  float r5 = at5 * reach;
  // Threads wave more the further they get from the core
  vec3 sway = sin(ray.yzx * 9.0 + q2.xyz * TAU + r5 * vec3(7.0, 9.0, 8.0) - uT * (0.7 + q2.w)) + 0.55 * sin(ray.zxy * 5.0 + q2.zxy * TAU + r5 * (12.0 + 10.0 * q2.y) - uT * 1.1);
  vec3 p5 = ray * r5 + sway * 0.085 * r5 * smoothstep(0.05, 0.7, r5);
  p5 += (aSeed.xyz - 0.5).yzx * 0.11 * exp(-r5 * 9.0);
  float syllable = fract(uT * 0.75 + q.w * 0.15);
  float pulse = exp(-pow((r5 - syllable * 1.25) * 8.0, 2.0)) * uLevel;
  float deep = 0.6 + 0.4 * smoothstep(-0.6, 0.6, p5.z);
  float a5 = mix((0.16 + 0.55 * exp(-r5 * 4.0) + 0.75 * pulse) * deep, 0.95 * deep, tip);
  float g5 = mix(0.0036 + 0.0024 * pulse + 0.0012 * exp(-r5 * 5.0), 0.0085 + 0.0075 * q.w * q.w, tip);

  vec3 p = p0 * uWa.x + p1 * uWa.y + p2 * uWa.z + p3 * uWb.x + p4 * uWb.y + p5 * uWb.z;
  float alpha = a0 * uWa.x + a1 * uWa.y + a2 * uWa.z + a3 * uWb.x + uWb.y + a5 * uWb.z;

  // Between shapes the dots drift loose, each on its own path, then settle
  float loose = clamp(1.0 - dot(uWa, uWa) - dot(uWb, uWb), 0.0, 1.0);
  vec3 wander = sin(aSeed.xyz * 40.0 + p.yzx * 3.0 + uT * (0.8 + aSeed.w));
  p += wander * (loose * (0.1 + 0.35 * aSeed.w * aSeed.w) + uDrift * (0.03 + 0.4 * aSeed.w * aSeed.w * aSeed.w));

  p.xz = rot(uTilt.x) * p.xz;
  p.yz = rot(uTilt.y) * p.yz;

  // Letting go: the outside comes loose first. Dots wind off along slow currents, hang back, and some
  // float past the viewer
  float order = 0.72 * clamp(1.05 - length(p.xy), 0.0, 1.0) + 0.28 * fract(aSeed.x * 43.7 + aSeed.w * 11.3);
  float loosed = smoothstep(0.0, 1.0, uAway * 1.9 - order * 0.9);
  float lift = loosed * loosed;
  vec3 wind = p * 1.5 + vec3(0.0, uT * 0.12, aSeed.z * 0.8);
  wind = vec3(sin(wind.y * 1.9 + wind.z) + cos(wind.y * 0.7 - uT * 0.2), cos(wind.x * 1.6 - wind.z) + sin(wind.x * 0.8), sin(wind.x * 1.2 + wind.y * 1.5));
  p.xy = rot(-lift * (0.75 + 0.35 * aSeed.y)) * p.xy * (1.0 + (0.12 + 0.45 * aSeed.x) * lift);
  p += wind * lift * vec3(0.2, 0.16, 0.3);
  p.y -= uAway * loosed * (0.25 + 0.95 * aSeed.z * aSeed.z);
  p.z += lift * 2.2 * pow(aSeed.w, 3.0);
  alpha *= 1.0 - loosed * (0.22 + 0.38 * smoothstep(0.5, 1.0, uAway));

  float persp = 3.6 / (3.6 - min(p.z, 2.8));
  vec2 s = p.xy * persp;
  alpha *= 1.0 - smoothstep(1.0, 1.38, max(abs(s.x), abs(s.y))) * step(0.001, uAway);

  float rim = smoothstep(.45,.99,length(s));
  float focus = exp(-abs(p.z-.09)*4.);
  alpha *= 1.+uWa.x*focus*.68 + uWa.y*rim*uLevel + uWa.z*glint*.76
    + uWb.x*inBeam*.66 + uWb.z*pulse*.94;
  // The cursor parts the dots
  vec2 d = s - uPointer;
  s += d / (length(d) + 0.02) * exp(-dot(d, d) * 11.0) * uPush * 0.17;

  // A press sends a travelling crest through the cloud, independent of dragging.
  float crest = 0.0;
  if (uTap.z < 1.0) {
    vec2 radial = s - uTap.xy;
    float delta = length(radial) - 1.65 * uTap.z;
    crest = exp(-70.0 * delta * delta) * (1.0 - uTap.z);
    s += radial / (length(radial) + 0.02) * 0.095 * crest;
  }
  gl_Position = vec4(s / ${OVERSCAN.toFixed(2)}, 0.0, 1.0);
  float small = (0.0052 + 0.0042 * aSeed.w) * mix(1.0, grain, uWa.z);
  // With fewer dots, the dust, beads and threads grow to make up for it
  float fill = clamp(sqrt(uDot * 125.0), 1.0, 1.8);
  small = mix(mix(small, g0 * fill, uWa.x), g3 * fill, uWb.x);
  small = mix(small, g5 * fill, uWb.z) * persp * uSize;
  // Past 1, the picture's dots grow a quarter as fast, or they would fill it in
  float big = uDot * 1.04 * sqrt(cover) * persp * (min(uSize, 1.0) + max(uSize - 1.0, 0.0) * 0.25);
  vSize = max(mix(small, big, uWb.y) * uPx, 1.0);
  vSize *= 1.0 + .42*focus*(uWa.x+uWa.z) + crest + 0.24 * uWa.y * uLevel;
  gl_PointSize = vSize + 1.0;
  vec2 down = rot(uTurn * uT * 0.18) * p.xy;
  float place = 4.0 * (1.0 - smoothstep(-0.85, 0.85, down.y + down.x * 0.35));
  vec3 ink = mix(uInk[0], uInk[1], clamp(place, 0.0, 1.0));
  ink = mix(ink, uInk[2], clamp(place - 1.0, 0.0, 1.0));
  ink = mix(ink, uInk[3], clamp(place - 2.0, 0.0, 1.0));
  ink = mix(ink, uInk[4], clamp(place - 3.0, 0.0, 1.0));
  // Split neutral light through the particle shell. Explicit palettes keep their colours.
  vec3 prism = .58+.42*cos(vec3(.6,2.2,4.1)+3.*p.z+2.6*s.y+sin(uT*.4));
  ink = mix(ink,ink*prism,(1.-uTint)*(1.-uWb.y)*(.78-.58*focus));
  // The picture in its own colours, or as light and dark of the dots' colour
  vec3 own = min(aCol * mix(1.3, 1.0, uLight), 1.0);
  vec3 toned = mix(ink * min(0.16 + 1.25 * lum, 1.0) + 0.35 * smoothstep(0.6, 1.0, lum), ink * (1.0 - 0.6 * (1.0 - lum) * (1.0 - lum)), uLight);
  vec3 tint = mix(ink, mix(own, min(toned, 1.0), uTint), smoothstep(0.25, 1.0, uWb.y) * uPicture);
  alpha *= mix(1.0, step(0.04, cover), uWb.y);
  vColor = vec4(tint, clamp(alpha, 0.0, 1.0));
}
`;

const FRAGMENT = `
precision mediump float;
varying vec4 vColor;
varying float vSize;
uniform float uShape; // 0 round, 1 square, 2 plus
void main() {
  vec2 q = abs(gl_PointCoord - 0.5) * (vSize + 1.0);
  float r = length(q);
  // Squares keep the area of a round dot; a plus reaches as far and is a third as thick
  if (uShape > 1.5) r = max(max(q.x, q.y), min(q.x, q.y) + vSize * 0.33);
  else if (uShape > 0.5) r = max(q.x, q.y) * 1.12;
  float a = vColor.a * (1.0 - smoothstep(vSize * 0.5 - 0.5, vSize * 0.5 + 0.5, r));
  gl_FragColor = vec4(vColor.rgb * a, a);
}
`;

/** Small, fixed pseudo-random sequence, so every visit draws the same cloud. */
function sequence(seed: number) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
}

/** Cuts a picture to 3:4 and reads one colour per dot. */
function samplePicture(picture: HTMLImageElement, cols: number, rows: number) {
  const c = document.createElement("canvas");
  c.width = cols;
  c.height = rows;
  const ctx = c.getContext("2d")!;
  ctx.imageSmoothingQuality = "high";
  const { naturalWidth: w, naturalHeight: h } = picture;
  const cut = Math.min(w / 3, h / 4);
  ctx.drawImage(picture, (w - cut * 3) / 2, (h - cut * 4) / 2, cut * 3, cut * 4, 0, 0, cols, rows);
  const { data } = ctx.getImageData(0, 0, cols, rows);
  const rgb = new Uint8Array(cols * rows * 3);
  for (let i = 0; i < cols * rows; i++) rgb.set([data[i * 4], data[i * 4 + 1], data[i * 4 + 2]], i * 3);
  return rgb;
}

export function DotAgent({ state = "idle", level, image, size = 320, dots, dotSize = 1, shape = "round", color, drift = 0, away = 0, speed = 1, interactive = true, className }: DotAgentProps) {
  const host = useRef<HTMLDivElement>(null);
  const { reduce, scale, spec } = useMotion();
  // One string, so a new array with the same colours doesn't count as a change
  const colors = (typeof color === "string" ? [color] : (color ?? [])).join("|");
  const props = { state, level, image, interactive, dots, dotSize, shape, colors, drift, away, speed, pace: 1 / scale };
  const live = useRef(props);
  const kick = useRef<() => void>(() => {});

  useEffect(() => {
    live.current = { state, level, image, interactive, dots, dotSize, shape, colors, drift, away, speed, pace: 1 / scale };
    kick.current();
  }, [state, level, image, interactive, dots, dotSize, shape, colors, drift, away, speed, scale]);

  useEffect(() => {
    const el = host.current;
    if (!el) return;

    const mount = () => {
      const canvas = document.createElement("canvas");
      canvas.setAttribute("aria-hidden", "true");
      const inset = `${((1 - OVERSCAN) / 2) * 100}%`;
      Object.assign(canvas.style, {
        position: "absolute",
        left: inset,
        top: inset,
        width: `${OVERSCAN * 100}%`,
        height: `${OVERSCAN * 100}%`,
        pointerEvents: "none",
      });
      el.appendChild(canvas);
      const gl = canvas.getContext("webgl", { alpha: true, premultipliedAlpha: true, antialias: false });
      if (!gl) {
        canvas.remove();
        return () => {};
      }

      const program = gl.createProgram()!;
      for (const [type, source] of [
        [gl.VERTEX_SHADER, VERTEX],
        [gl.FRAGMENT_SHADER, FRAGMENT],
      ] as const) {
        const shader = gl.createShader(type)!;
        gl.shaderSource(shader, source);
        gl.compileShader(shader);
        if (process.env.NODE_ENV !== "production" && !gl.getShaderParameter(shader, gl.COMPILE_STATUS)) console.warn("DotAgent:", gl.getShaderInfoLog(shader));
        gl.attachShader(program, shader);
        gl.deleteShader(shader);
      }
      gl.linkProgram(program);
      gl.useProgram(program);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

      const buffers = new Map<string, WebGLBuffer>();
      const attribute = (name: string, data: Float32Array | Uint8Array, size: number) => {
        const buffer = buffers.get(name) ?? gl.createBuffer()!;
        buffers.set(name, buffer);
        gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
        gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
        const at = gl.getAttribLocation(program, name);
        gl.enableVertexAttribArray(at);
        gl.vertexAttribPointer(at, size, data instanceof Uint8Array ? gl.UNSIGNED_BYTE : gl.FLOAT, data instanceof Uint8Array, 0, 0);
      };
      const loc = (name: string) => gl.getUniformLocation(program, name);
      const at = {
        t: loc("uT"), wa: loc("uWa"), wb: loc("uWb"), level: loc("uLevel"), spin: loc("uSpin"), tilt: loc("uTilt"),
        tap: loc("uTap"), pointer: loc("uPointer"), push: loc("uPush"), px: loc("uPx"), dot: loc("uDot"), size: loc("uSize"), ink: loc("uInk"), turn: loc("uTurn"), tint: loc("uTint"), drift: loc("uDrift"), away: loc("uAway"), shape: loc("uShape"), light: loc("uLight"), picture: loc("uPicture"),
      };

      // One dot per cell of the 3:4 picture. A new count refills the buffers in place, so nothing restarts
      let count = 0;
      let built: number | undefined;
      let art: HTMLImageElement | null = null;
      const build = () => {
        built = live.current.dots;
        const wanted = built ?? Math.min(38000, Math.max(4000, el.clientWidth * 62));
        const cols = Math.max(12, Math.round(Math.sqrt(wanted * 0.75)));
        const rows = Math.round((cols * 4) / 3);
        count = cols * rows;
        const random = sequence(4219);
        const dir = new Float32Array(count * 3);
        const seed = new Float32Array(count * 4);
        const uv = new Float32Array(count * 2);
        for (let i = 0; i < count; i++) {
          // Fibonacci sphere, top to bottom, so the top of the sphere becomes the top of the picture
          const y = 1 - (2 * (i + 0.5)) / count;
          const r = Math.sqrt(1 - y * y);
          const a = i * 2.399963;
          dir.set([Math.cos(a) * r, y, Math.sin(a) * r], i * 3);
          seed.set([random(), random(), random(), random()], i * 4);
          uv.set([((i % cols) + 0.5) / cols, (Math.floor(i / cols) + 0.5) / rows], i * 2);
        }
        attribute("aDir", dir, 3);
        attribute("aSeed", seed, 4);
        attribute("aUv", uv, 2);
        attribute("aCol", art ? samplePicture(art, cols, rows) : new Uint8Array(count * 3).fill(128), 3);
        gl.uniform1f(at.dot, 2 / rows);
      };
      build();

      let disposed = false;
      let raf = 0;
      let last = 0;

      // Colours ease to a new pick instead of snapping: five stops, and how much the picture is tinted
      const inkGoal = new Float32Array(16);
      const ink = new Float32Array(16);
      let inkKey = "";
      const readColors = () => {
        const { colors } = live.current;
        const text = cssColor("--text-primary", el);
        const stops = colors ? colors.split("|").map((c) => cssColor(c, el)) : [text];
        // Any number of colours, spread evenly over the five stops
        for (let i = 0; i < 5; i++) {
          const spot = (i / 4) * (stops.length - 1);
          const a = stops[Math.floor(spot)];
          const b = stops[Math.ceil(spot)];
          for (let c = 0; c < 3; c++) inkGoal[i * 3 + c] = a[c] + (b[c] - a[c]) * (spot % 1);
        }
        inkGoal[15] = colors ? 1 : 0;
        gl.uniform1f(at.turn, stops.length > 2 && !reduce ? 1 : 0);
        inkKey = colors;
        gl.uniform1f(at.light, text[0] < 0.5 ? 1 : 0);
      };
      readColors();
      ink.set(inkGoal);
      const theme = new MutationObserver(() => {
        readColors();
        ink.set(inkGoal);
        kick.current();
      });
      theme.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });

      // The last picture stays up until the next has loaded
      let shown: string | undefined;
      const loadPicture = () => {
        const src = live.current.image;
        shown = src;
        if (!src) {
          art = null;
          gl.uniform1f(at.picture, 0);
          return;
        }
        const picture = new Image();
        picture.crossOrigin = "anonymous";
        picture.src = src;
        picture
          .decode()
          .then(() => {
            if (disposed || shown !== src) return;
            art = picture;
            build();
            gl.uniform1f(at.picture, 1);
            kick.current();
          })
          .catch(() => {});
      };
      loadPicture();

      // Each weight is a critically damped spring. They share one set of constants, so they always sum to 1
      const weight = STATES.map((s) => Number(s === live.current.state));
      const speed = STATES.map(() => 0);
      const tilt = { x: 0, y: 0 };
      const aim = { x: 0, y: 0 };
      const tap = { x: 0, y: 0, age: 1 };
      const pointer = { x: 9, y: 9, on: 0, push: 0 };
      const drag = { id: -1, x: 0, v: 0 };
      let time = 3;
      let spin = 0;
      let voice = 0.15;
      let away = 0;

      const resize = () => {
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const size = Math.max(1, Math.round(el.clientWidth * OVERSCAN * dpr));
        if (canvas.width !== size) {
          canvas.width = canvas.height = size;
          gl.viewport(0, 0, size, size);
        }
        gl.uniform1f(at.px, size / OVERSCAN / 2);
      };

      const draw = (now: number) => {
        raf = 0;
        const props = live.current;
        if (props.dots !== built) build();
        if (props.image !== shown) loadPicture();
        if (inkKey !== props.colors) readColors();
        const real = (last ? Math.min((now - last) / 1000, 0.05) : 0) * props.pace;
        last = now;
        const dt = real * spec.tempo * props.speed;
        time += dt;
        const stiffness = 4 / motionSpec.spring.layout.visualDuration;
        STATES.forEach((s, i) => {
          const goal = Number(s === props.state);
          if (reduce) {
            weight[i] = goal;
            return;
          }
          // Semi-implicit, two steps a frame: steady at any frame rate
          for (let k = 0; k < 2; k++) {
            const h = real / 2;
            speed[i] += ((goal - weight[i]) * stiffness * stiffness - 2 * stiffness * speed[i]) * h;
            weight[i] += speed[i] * h;
          }
        });

        const t = time * 1000;
        const simulated =
          props.state === "speaking"
            ? 0.35 + 0.6 * Math.abs(Math.sin(t / 260) * Math.sin(t / 97 + 1))
            : props.state === "listening"
              ? 0.2 + 0.7 * Math.abs(Math.sin(t / 330) * Math.sin(t / 140 + 1))
              : 0.1;
        const input = typeof props.level === "object" ? props.level?.current : props.level;
        const heard = typeof input === "number" && Number.isFinite(input) ? Math.max(0, Math.min(1, input)) : simulated;
        voice += (heard - voice) * (reduce ? 1 : 1 - Math.exp(-real * 12));

        if (drag.id < 0) {
          drag.v *= Math.exp(-real * 2.2);
          spin += drag.v * real + dt * 0.22;
        }
        const follow = 1 - Math.exp(-real * 5);
        tilt.x += (aim.x - tilt.x) * follow;
        tilt.y += (aim.y - tilt.y) * follow;
        pointer.push += (pointer.on - pointer.push) * (1 - Math.exp(-real * 7));

        gl.uniform1f(at.t, time);
        gl.uniform3f(at.wa, weight[0], weight[1], weight[2]);
        gl.uniform3f(at.wb, weight[3], weight[4], weight[5]);
        gl.uniform1f(at.level, voice);
        gl.uniform1f(at.size, props.dotSize);
        const ease = reduce ? 1 : 1 - Math.exp(-real * 7);
        for (let i = 0; i < 16; i++) ink[i] += (inkGoal[i] - ink[i]) * ease;
        gl.uniform3fv(at.ink, ink.subarray(0, 15));
        gl.uniform1f(at.tint, ink[15]);
        gl.uniform1f(at.drift, props.drift);
        const left = (typeof props.away === "object" ? props.away?.current : props.away) ?? 0;
        away += (Math.min(1, Math.max(0, left)) - away) * (1 - Math.exp(-real * 6));
        gl.uniform1f(at.away, reduce ? 0 : away);
        gl.uniform1f(at.shape, SHAPES.indexOf(props.shape));
        gl.uniform1f(at.spin, spin);
        gl.uniform2f(at.tilt, reduce ? 0 : tilt.x, reduce ? 0 : tilt.y);
        tap.age = props.interactive && !reduce ? Math.min(1, tap.age + real / motionSpec.spring.emphasis.visualDuration) : 1;
        gl.uniform3f(at.tap, tap.x, tap.y, tap.age);
        gl.uniform2f(at.pointer, pointer.x, pointer.y);
        gl.uniform1f(at.push, reduce ? 0 : pointer.push);
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.drawArrays(gl.POINTS, 0, count);
        if (!reduce) raf = requestAnimationFrame(draw);
      };

      kick.current = () => {
        if (disposed || raf) return;
        last = 0;
        draw(performance.now());
      };

      const leave = () => {
        pointer.on = 0;
        aim.x = aim.y = 0;
      };
      const move = (e: PointerEvent) => {
        if (!live.current.interactive) return leave();
        const box = el.getBoundingClientRect();
        const x = ((e.clientX - box.left) / box.width) * 2 - 1;
        const y = 1 - ((e.clientY - box.top) / box.height) * 2;
        aim.x = Math.max(-1, Math.min(1, x)) * 0.32;
        aim.y = Math.max(-1, Math.min(1, y)) * 0.2;
        pointer.x = x;
        pointer.y = y;
        pointer.on = Number(Math.hypot(x, y) < 1.25 && (e.pointerType === "mouse" || drag.id >= 0));
        if (drag.id === e.pointerId) {
          const step = ((e.clientX - drag.x) / box.width) * 3.2;
          drag.x = e.clientX;
          spin += step;
          drag.v = Math.max(-9, Math.min(9, drag.v * 0.6 + step * 60 * 0.4));
        }
      };
      const down = (e: PointerEvent) => {
        if (reduce || !live.current.interactive || !e.isPrimary || e.button !== 0) return;
        drag.id = e.pointerId;
        drag.x = e.clientX;
        drag.v = 0;
        move(e);
        tap.x = pointer.x;
        tap.y = pointer.y;
        tap.age = 0;
        el.setPointerCapture(e.pointerId);
      };
      const up = (e: PointerEvent) => {
        if (drag.id !== e.pointerId) return;
        drag.id = -1;
        if (e.pointerType !== "mouse") pointer.on = 0;
      };
      window.addEventListener("pointermove", move, { passive: true });
      document.documentElement.addEventListener("pointerleave", leave);
      el.addEventListener("pointerdown", down);
      el.addEventListener("pointerup", up);
      el.addEventListener("pointercancel", up);

      const ro = new ResizeObserver(() => {
        resize();
        if (reduce || !raf) kick.current();
      });
      ro.observe(el);
      resize();
      kick.current();

      return () => {
        disposed = true;
        cancelAnimationFrame(raf);
        kick.current = () => {};
        ro.disconnect();
        theme.disconnect();
        window.removeEventListener("pointermove", move);
        document.documentElement.removeEventListener("pointerleave", leave);
        el.removeEventListener("pointerdown", down);
        el.removeEventListener("pointerup", up);
        el.removeEventListener("pointercancel", up);
        buffers.forEach((b) => gl.deleteBuffer(b));
        gl.deleteProgram(program);
        gl.getExtension("WEBGL_lose_context")?.loseContext();
        canvas.remove();
      };
    };

    // Browsers cap live WebGL contexts, so hold one only while the dots are on or near the screen
    let unmount: (() => void) | null = null;
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting && !unmount) unmount = mount();
        else if (!entry.isIntersecting && unmount) {
          unmount();
          unmount = null;
        }
      },
      { rootMargin: "200px" },
    );
    io.observe(el);
    return () => {
      io.disconnect();
      unmount?.();
    };
  }, [reduce, spec.tempo]);

  return (
    <div
      ref={host}
      role="img"
      aria-label={`AI agent, ${state}`}
      className={cn("relative aspect-square shrink-0 select-none", interactive && "cursor-grab touch-pan-y active:cursor-grabbing", className)}
      style={{ width: size }}
    />
  );
}
