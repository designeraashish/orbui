"use client";

import { character } from "@/lib/agent-character";
import { useAgentStage, type AgentFaceProps } from "@/lib/agent-stage";
import { cn } from "@/lib/utils";

export type FaceSlicesProps = AgentFaceProps;

/* A soft character cut into pastel slices. Slices sway at rest, close up to listen, twist to think, one slice slides out and scans to search, they fan apart to create. */
const PASSES = character(`
float body(vec3 q) {
  float N = 13.0;
  float spread = 1.0 + 0.30 * uC * (0.5 + 0.5 * sin(uB * 2.5));
  vec3 p = q; p.y /= spread;
  float id = floor(p.y * N);
  float sc = (id + 0.5) / N;
  p.x += 0.025 * sin(id * 0.9 + uT * 2.0) * (uI + 2.0 * voice());
  p.xz = rot(id * 0.07 * tW() * sin(uT * 0.7)) * p.xz;
  float pop = sW() * exp(-pow((sc - 0.42 * sin(uT * 1.8)) * 7.0, 2.0));
  p.z -= 0.10 * pop;
  float blob = sdEll(p, vec3(0.48, 0.50, 0.44));
  float slab = (abs(fract(p.y * N) - 0.5) - 0.5 * (0.64 + 0.26 * uL)) / N;
  gP = vec3(sc, id, pop);
  return max(blob, slab);
}
vec3 surf(vec3 q, vec3 n, vec3 rd, float occ) {
  float t = smoothstep(-0.48, 0.48, gP.x);
  vec3 base = mix(mix(vec3(0.15, 0.75, 1.0), vec3(0.50, 0.30, 1.0), smoothstep(0.0, 0.55, t)), vec3(1.0, 0.35, 0.70), smoothstep(0.55, 1.0, t));
  vec3 col = shade(base * 0.85, n, rd, 0.9, 0.3, vec3(0.6, 0.9, 1.0) * 0.35, occ);
  float seam = smoothstep(0.55, 0.95, abs(n.y));
  col += mix(vec3(0.3, 0.9, 1.0), vec3(1.0, 0.5, 0.9), t) * seam * (0.55 + 0.6 * voice() + 0.5 * uL * uLevel) + vec3(0.6, 1.0, 1.0) * gP.z * 0.8;
  float front = smoothstep(0.12, 0.26, q.z);
  float d = faceD(q.xy - vec2(0.0, -0.02), 0.15);
  col = mix(col, vec3(1.6), fillW(d) * front);
  col += vec3(0.6, 0.9, 1.0) * exp(-max(d, 0.0) * 35.0) * 0.35 * front;
  return col;
}
vec4 aura(float md) { float g = exp(-md * 9.0) * 0.2; return vec4(vec3(0.45, 0.5, 1.0) * g, g); }

vec4 shadowTint() { return vec4(vec3(0.0), 0.45); }
`);

export function FaceSlices({ state = "idle", level, size = 320, interactive = true, className }: FaceSlicesProps) {
  const stage = useAgentStage({ passes: PASSES, state, level, interactive, maxDpr: 1.5, settled: 2.2 });
  return <div ref={stage} role="img" aria-label={`AI agent, ${state}`} className={cn("relative aspect-square shrink-0 select-none", className)} style={{ width: size }} />;
}
