"use client";

import { useAgentStage, type ShaderBackgroundProps, type StagePass } from "@/lib/agent-stage";
import { cn } from "@/lib/utils";

/* Everything an answer is made from, on its way to the prompt. Dotted paths rise from the
   edge of the page and meet at the box; light runs up them while it thinks and back down
   them when it speaks. */

const COLORS = {
  dark: ["#3a3a40", "#77777f", "#f4f4f6", "#ff5a1f"],
  light: ["#d3d3d7", "#9a9aa1", "#1c1c1f", "#ff4a12"],
};

const PASSES: StagePass[] = [
  {
    mode: "points",
    count: 128 * 74,
    vert: `
out vec3 vC;
out float vA;
flat out float vR;
void main() {
  int lane = gl_VertexID / 74, j = gl_VertexID % 74;
  // Lanes 0–63 rise from below the page, 64–127 come down from above it, so context reaches the box from every side
  bool above = lane >= 64;
  float u = (float(lane % 64) + 0.5) / 64.0, s = float(j) / 73.0, r = rnd(lane, 1), r2 = rnd(lane, 2);
  float k = u * 2.0 - 1.0;
  vec2 from = vec2(uRes.x * (0.5 + k * 0.56), -0.02 * uRes.y), to = vec2(uBox.x + k * max(uBox.z, uRes.x * 0.12) * 0.94, uBox.y - uBox.w - 9.0 * uDpr);
  if (above) {
    from.y = 1.02 * uRes.y;
    to.y = uBox.y + uBox.w + 9.0 * uDpr;
  }
  float tall = to.y - from.y;
  vec2 a = from + vec2(0.0, tall * (0.46 + 0.12 * abs(k))), b = to - vec2(0.0, tall * (0.52 - 0.10 * abs(k)));
  vec2 p = mix(mix(mix(from, a, s), mix(a, b, s), s), mix(mix(a, b, s), mix(b, to, s), s), s);
  vec2 m = (p * 2.0 - uRes) / min(uRes.x, uRes.y) - uMouse;
  float near = uHover * exp(-dot(m, m) * 12.0);
  p += normalize(m + 1e-4) * near * 16.0 * uDpr;
  // Light on the path. Up is toward the prompt
  float up1 = fract(s - uT * (0.10 + 0.10 * r) - r * 9.0), up2 = fract(s - uT * (0.30 + 0.28 * r) - r2 * 9.0), down = fract(-s * 1.2 + uV * 0.20 + r * 0.35 + abs(k) * 0.4);
  // Idle: a few slow sparks. Thinking: quick pulses on almost every lane. Creating: lanes fill solid toward the box. Speaking: the voice runs back out
  float idle = pow(up1, 16.0) * step(0.62, r2), think = pow(up2, 3.5) * step(0.08, r2) * 1.3;
  float say = pow(down, 2.5) * (0.45 + 1.8 * uLevel), make = smoothstep(0.0, 0.08, uB * 0.34 * (0.7 + 0.6 * r) - (1.0 - s)) * (0.70 + 0.30 * sin(s * 30.0 - uT * 5.0 + r * 6.0));
  float hear = pow(s, 3.0) * (0.25 + 1.3 * uLevel) * (0.6 + 0.4 * sin(s * 40.0 - uT * 9.0));
  float lit = clamp(idle * uI + think * uK + make * uC + say * uS + hear * uL + near * 0.8, 0.0, 1.0);
  float hot = step(0.70 - 0.22 * (uK + uC + uS), r) * smoothstep(0.25, 0.75, lit);
  vC = mix(mix(uCol[0], uCol[2], lit), uCol[3], hot);
  // The lanes above pass behind the headline, so they stay quieter
  vA = mix(above ? 0.22 : 0.75, above ? 0.8 : 1.0, lit) * smoothstep(0.0, 0.10, s);
  vR = r;
  gl_Position = vec4(p / uRes * 2.0 - 1.0, 0.0, 1.0);
  gl_PointSize = mix(2.6, 7.0, lit) * uDpr;
}
`,
    frag: `
in vec3 vC;
in float vA;
flat in float vR;
void main() {
  float a = smoothstep(1.0, 0.72, length(gl_PointCoord * 2.0 - 1.0)) * vA;
  o = vec4(vC * a, a);
}
`,
  },
];

export function ContextBackground({ state = "idle", level, colors = COLORS, speed, interactive, className, children }: ShaderBackgroundProps) {
  const ref = useAgentStage({ passes: PASSES, state, level, colors, speed, interactive, behind: true, maxDpr: 2 });
  return (
    <div ref={ref} className={cn("relative isolate overflow-hidden", className)}>
      {children}
    </div>
  );
}
