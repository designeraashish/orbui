"use client";

import { useAgentStage, type AgentFaceProps, type StagePass } from "@/lib/agent-stage";
import { cn } from "@/lib/utils";

export type FaceSlicesProps = AgentFaceProps;

/* A head described by three half-profiles (front, back, side) plus a few bumps for
   the features, sampled once per layer. Each layer is a lid and a band round its edge. */

const HEAD = `
const float FRONT[17] = float[17](.24,.22,.24,.40,.57,.575,.585,.57,.555,.56,.61,.635,.625,.58,.49,.34,.03);
const float BACK[17] = float[17](.44,.42,.41,.41,.43,.49,.57,.63,.67,.70,.71,.71,.69,.63,.53,.36,.03);
const float SIDE[17] = float[17](.31,.30,.30,.31,.37,.425,.465,.49,.505,.515,.525,.53,.52,.48,.40,.28,.03);
float profile(float a[17], float y) {
  float x = clamp((y + 1.0) * 8.0, 0.0, 15.999);
  int i = int(x);
  float f = x - float(i);
  float p0 = a[max(i - 1, 0)], p1 = a[i], p2 = a[i + 1], p3 = a[min(i + 2, 16)];
  return 0.5 * (2.0 * p1 + (p2 - p0) * f + (2.0 * p0 - 5.0 * p1 + 4.0 * p2 - p3) * f * f + (3.0 * p1 - p0 - 3.0 * p2 + p3) * f * f * f);
}
float bump(float x, float w) { return exp(-x * x / (w * w)); }
/** How far the features push the front of the face out at (x, y). */
  float features(float x, float y, float open) {
  float ax = abs(x), z = 0.0;
  z += 0.20 * smoothstep(0.30, -0.07, y) * smoothstep(-0.165, -0.085, y) * bump(x, mix(0.062, 0.095, smoothstep(0.15, -0.1, y)));
  z -= 0.105 * bump(ax - 0.195, 0.10) * bump(y - 0.125, 0.085);
  z += 0.055 * bump(ax - 0.195, 0.062) * bump(y - 0.115, 0.042);
  z += 0.035 * bump(ax - 0.19, 0.14) * bump(y - 0.265, 0.055);
  z += 0.030 * bump(ax - 0.30, 0.10) * bump(y + 0.06, 0.11);
  z += 0.070 * bump(x, 0.145) * (bump(y + 0.265, 0.036) + bump(y + 0.365, 0.040));
  z -= (0.02 + open * 0.20) * bump(x, 0.125) * bump(y + 0.315, 0.020 + open * 0.028);
  z += 0.055 * bump(x, 0.15) * bump(y + 0.52, 0.075);
  return z;
}
`;

const SLICES = `
${HEAD}

const float N = 46.0;
vec2 ring(float y, float th, float open) {
  float c = cos(th), s = sin(th);
  float w = profile(SIDE, y), x = w * s;
  float z = c > 0.0 ? profile(FRONT, y) * pow(c, 0.82) : -profile(BACK, y) * pow(-c, 0.9);
  z += features(x, y, open) * smoothstep(0.0, 0.45, c);
  x += sign(s) * 0.075 * bump(y - 0.06, 0.13) * bump(c + 0.10, 0.16);
  return vec2(x, z);
}
vec3 place(vec2 q, float y, float open, out float ly) {
  // Thinking: every layer turns on its own; creating: layers drop in and stack up
  float wave = sin(y * 2.6 - uT * 1.1);
  q = rot(uK * (0.85 * wave) + 0.1 * uI * sin(y * 1.5 + uT * 0.5)) * q;
  float cyc = fract(uB * 0.13 + 0.02), up = (y + 1.0) * 0.5;
  float gone = uC * (1.0 - smoothstep(up * 0.34, up * 0.34 + 0.14, cyc)) + uC * smoothstep(0.93, 1.0, cyc);
  float m = (floor((y / 0.985 + 1.0) * 0.5 * N) + 0.5) / N * 2.0 - 1.0;
  ly = y - open * 0.085 * smoothstep(-0.29, -0.33, m) * smoothstep(-0.95, -0.5, m) * smoothstep(0.05, 0.42, q.y);
  vec3 p = vec3(q.x, ly * 1.02 + gone * (1.0 + up * 0.9), q.y);
  p.xz = rot((-0.52 + 0.95 * uL * 0.75) * (1.0 - uHover) + uMouse.x * 0.75 + 0.22 * sin(uT * 0.4) * (1.0 - uL) - uK * 0.2) * p.xz;
  p.xy = rot(0.10 * uL) * p.xy;
  p.yz = rot(0.30 * (1.0 - uHover) + 0.10 * uHover + uMouse.y * 0.35) * p.yz;
  return p * 0.84 + vec3(0.0, -0.02, 0.0);
}
`;

const PASSES: StagePass[] = [
  {
    depth: true,
    count: 96 * 3 * 2,
    instances: 46,
    vert: `
${SLICES}

out float vT;
void main() {
  float y = (float(gl_InstanceID) + 0.5) / N * 2.0 - 1.0;
  y = y * 0.985;
  float open = uS * uLevel;
  int tri = gl_VertexID / 3, k = gl_VertexID % 3;
  bool top = tri < 96;
  tri = tri % 96;
  float th = float(tri + (k == 2 ? 1 : 0)) / 96.0 * TAU;
  vec2 q = k == 0 ? vec2(0.0, 0.02) : ring(y, th, open);
  float ly;
  vec3 p = place(q, y + (top ? 0.0135 : -0.0135), open, ly);
  gl_Position = cam(p);
  vT = top ? mix(0.10, 0.16, length(q)) : 0.03;
}
`,
    frag: `
in float vT;
void main() { o = vec4(clay(uLight > 0.5 ? 0.25 + vT * 2.4 : vT), 1.0); }
`,
  },
  {
    depth: true,
    mode: "strip",
    count: 2 * 193,
    instances: 46,
    vert: `
${SLICES}

out float vT;
void main() {
  float y = ((float(gl_InstanceID) + 0.5) / N * 2.0 - 1.0) * 0.985;
  float open = uS * uLevel;
  float th = float(gl_VertexID / 2) / 192.0 * TAU, e = 0.03;
  float h = (gl_VertexID & 1) == 0 ? -0.0135 : 0.0135, ly, l2;
  vec3 p = place(ring(y, th, open), y + h, open, ly);
  vec3 a = place(ring(y, th - e, open), y, open, l2), b = place(ring(y, th + e, open), y, open, l2);
  vec3 up = place(ring(y + 0.02, th, open), y + 0.02, open, l2) - place(ring(y - 0.02, th, open), y - 0.02, open, l2);
  vec3 n = normalize(cross(b - a, up));
  vec3 d = normalize(b - a);
  if (uK + uC > 0.02) n = normalize(mix(n, normalize(vec3(-d.z, 0.28, d.x)), min(1.0, uK + uC)));
  gl_Position = cam(p);
  float lit = max(dot(n, normalize(vec3(-0.65, 0.5, 0.6))), 0.0);
  float rim = pow(1.0 - abs(n.z), 3.0) * max(n.x, 0.0);
  vT = 0.13 + 0.92 * pow(lit, 1.25) + 0.35 * rim;
}
`,
    frag: `
in float vT;
void main() { o = vec4(clay(vT), 1.0); }
`,
  },
];

export function FaceSlices({ state = "idle", level, size = 320, interactive = true, className }: FaceSlicesProps) {
  const stage = useAgentStage({ passes: PASSES, state, level, interactive });
  return <div ref={stage} role="img" aria-label={`AI agent, ${state}`} className={cn("relative aspect-square shrink-0 select-none", className)} style={{ width: size }} />;
}
