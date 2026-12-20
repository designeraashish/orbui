"use client";

import { character, NO_AURA } from "@/lib/agent-character";
import { useAgentStage, type AgentFaceProps } from "@/lib/agent-stage";
import { cn } from "@/lib/utils";

export type TwoEyesProps = AgentFaceProps;

/* A black lacquer pebble with glowing eyes and a colour rim light. */
const PASSES = character(`
float body(vec3 q) { return sdRoundBox(q, vec3(0.58, 0.44, 0.42), 0.30); }
vec3 surf(vec3 q, vec3 n, vec3 rd, float occ) {
  float ndv = max(dot(n, -rd), 0.0);
  vec3 col = shade(vec3(0.03, 0.03, 0.045), n, rd, 1.0, 0.0, vec3(0.0), occ);
  vec3 rimC = mix(vec3(0.95, 0.30, 1.0), vec3(0.20, 0.80, 1.0), 0.5 + 0.5 * q.x / 0.6);
  col += rimC * pow(1.0 - ndv, 2.5) * smoothstep(0.3, -0.6, n.y) * (1.2 + 0.6 * voice() + 0.4 * uC);
  float front = smoothstep(0.15, 0.30, q.z);
  float d = faceD((q.xy - vec2(0.0, 0.02)) / 1.3, 0.16);
  col = mix(col, vec3(1.7), fillW(d) * front);
  col += vec3(0.6, 0.8, 1.0) * exp(-max(d, 0.0) * 30.0) * 0.45 * front;
  return col;
}
${NO_AURA}
vec4 shadowTint() { return vec4(vec3(0.0), 0.5); }
`);

export function TwoEyes({ state = "idle", level, size = 320, interactive = true, className }: TwoEyesProps) {
  const stage = useAgentStage({ passes: PASSES, state, level, interactive, maxDpr: 1.5, settled: 2.2 });
  return <div ref={stage} role="img" aria-label={`AI agent, ${state}`} className={cn("relative aspect-square shrink-0 select-none", className)} style={{ width: size }} />;
}
