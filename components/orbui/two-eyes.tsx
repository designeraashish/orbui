"use client";

import { useAgentStage, type AgentFaceProps, type StagePass } from "@/lib/agent-stage";
import { cn } from "@/lib/utils";

export type TwoEyesProps = AgentFaceProps;

/* A rounded box traced in the fragment shader, lit by two softboxes, with the eyes
   drawn on its front in its own space so they turn with it. */

const PASSES: StagePass[] = [
  {
    frag: `
vec2 look;
float bob;
vec3 pose(vec3 p) {
  p.y -= bob;
  p.xy = rot(0.16 * uL * sin(uT * 0.7 + 1.0) + 0.10 * uK) * p.xy;
  p.xz = rot(look.x) * p.xz;
  p.yz = rot(look.y) * p.yz;
  return p;
}
float body(vec3 p) {
  p.x /= 1.0 + 0.05 * uLevel;
  p.y /= 1.0 - 0.06 * uLevel;
  vec3 q = abs(p) - vec3(0.36, 0.26, 0.20);
  return length(max(q, 0.0)) + min(max(q.x, max(q.y, q.z)), 0.0) - 0.36;
}
float map(vec3 p) { return body(pose(p)); }
float pill(vec2 p, vec2 b) {
  float r = min(b.x, b.y);
  vec2 q = abs(p) - b + r;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}
void main() {
  vec2 wander = vec2(sin(uT * 0.53) + 0.6 * sin(uT * 1.31), 0.5 * sin(uT * 0.71));
  look = mix(wander * 0.22, vec2(uMouse.x, uMouse.y) * 0.55, uHover);
  look = mix(look, vec2(0.34 * sin(uT * 0.5), 0.30), uK * (1.0 - uHover * 0.7));
  look = mix(look, vec2(0.36 * sin(uT * 1.5), -0.30), uC * (1.0 - uHover * 0.7));
  look = -look;
  bob = 0.035 * sin(uT * 1.3) + 0.05 * uLevel * uS;
  vec3 ro = vec3(0.0, 0.0, 4.4), rd = normalize(vec3(v, -4.4));
  float t = 3.0, near = 1.0;
  bool hit = false;
  for (int i = 0; i < 64; i++) {
    vec3 p = ro + rd * t;
    float d = map(p);
    near = min(near, d);
    if (d < 0.0008) {
      hit = true;
      break;
    }
    t += d;
    if (t > 6.0) break;
  }
  float edge = 1.6 / (min(uRes.x, uRes.y) * 0.5);
  float a = hit ? 1.0 : 1.0 - smoothstep(0.0, edge * 1.6, near);
  if (a <= 0.0) {
    o = vec4(0.0);
    return;
  }
  vec3 p = ro + rd * t;
  vec2 e = vec2(0.002, 0.0);
  vec3 n = normalize(vec3(map(p + e.xyy) - map(p - e.xyy), map(p + e.yxy) - map(p - e.yxy), map(p + e.yyx) - map(p - e.yyx)));
  vec3 r = reflect(rd, n);
  // Studio light: one tall softbox on the left, a thin one on the right, a floor bounce
  float box = smoothstep(0.18, 0.30, r.y) * smoothstep(0.88, 0.70, r.y) * smoothstep(-0.86, -0.70, r.x) * smoothstep(-0.22, -0.36, r.x);
  // Only the rounded edges catch it: a flat face would light up as one grey square
  vec3 q = pose(p);
  float strip = smoothstep(0.80, 0.90, r.x) * smoothstep(-0.5, 0.2, r.y) * smoothstep(0.9, 0.5, r.y);
  float rounded = smoothstep(0.02, 0.20, length(max(abs(q.xy) - vec2(0.36, 0.26), 0.0)));
  box *= rounded;
  strip *= rounded;
  float fres = pow(1.0 - max(dot(n, -rd), 0.0), 4.0);
  float shade = 0.045 + 0.07 * max(dot(n, normalize(SUN)), 0.0) + 0.30 * box + 0.42 * strip + 0.20 * fres * (0.4 + 0.6 * max(n.y, 0.0));
  vec3 col = vec3(shade);
  // Face
  if (q.z > 0.0) {
    vec2 f = q.xy - vec2(0.0, 0.03);
    f += vec2(sin(uT * 0.53) * 0.02, 0.0);
    float b = fract(uT * 0.23), blink = 1.0 - 0.94 * (smoothstep(0.0, 0.012, b) - smoothstep(0.018, 0.045, b)) * (1.0 - uC);
    float sd = 1.0;
    for (int i = 0; i < 2; i++) {
      float s = i == 0 ? -1.0 : 1.0;
      vec2 g = f - vec2(s * 0.205, 0.0);
      float h = 0.150 * (1.0 + 0.32 * uL - 0.58 * uK * (s < 0.0 ? 1.15 : 0.75) + 0.30 * uLevel * uS) * blink;
      float w = 0.076 * (1.0 + 0.18 * uL + 0.22 * uK - 0.05 * uLevel);
      float tall = pill(rot(-s * 0.16 * uK) * g, vec2(w, max(h, 0.012)));
      // Creating: happy arcs
      vec2 k = g + vec2(0.0, 0.055);
      float arc = abs(length(k) - 0.115) - 0.034;
      arc = max(arc, -k.y - 0.0);
      arc = min(arc, length(vec2(abs(k.x) - 0.115, k.y)) - 0.034);
      sd = min(sd, mix(tall, arc, smoothstep(0.25, 0.75, uC)));
    }
    col = mix(col, vec3(0.98), 1.0 - smoothstep(-edge * 0.6, edge * 0.8, sd));
  }
  o = vec4(col * a, a);
}
`,
  },
];

export function TwoEyes({ state = "idle", level, size = 320, interactive = true, className }: TwoEyesProps) {
  const stage = useAgentStage({ passes: PASSES, state, level, interactive, maxDpr: 1.5 });
  return <div ref={stage} role="img" aria-label={`AI agent, ${state}`} className={cn("relative aspect-square shrink-0 select-none", className)} style={{ width: size }} />;
}
