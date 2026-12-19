"use client";

import { useAgentStage, type ShaderBackgroundProps, type StagePass } from "@/lib/agent-stage";
import { cn } from "@/lib/utils";

/* A field of small pixel arrows, all pointing onward. Two streams of them light up on
   either side of the words and climb, faster while your AI works. */

const COLORS = {
  dark: ["#030a1f", "#1f52dd", "#86bdff", "#e4fbff"],
  light: ["#ffffff", "#cfe0ff", "#4f86ff", "#1440d8"],
};

const PASSES: StagePass[] = [
  {
    frag: `
void main() {
  vec2 uv = gl_FragCoord.xy / uRes;
  float cell = 14.0 * uDpr;
  vec2 id = floor(gl_FragCoord.xy / cell), at = (id + 0.5) * cell, p = at / uRes;
  // The sky: the page above, deepening to the brightest color along the bottom edge
  // The glow climbs while the AI works, highest while it speaks
  float dome = uv.y + 0.16 * pow(abs(uv.x * 2.0 - 1.0), 2.0) - 0.05 * uLevel - 0.015 * sin(uT * 0.5) - 0.06 * uK - 0.10 * uC - (0.08 + 0.10 * uLevel) * uS;
  vec3 sky = mix(uCol[1], uCol[0], smoothstep(0.30, 0.95, dome));
  sky = mix(uLight > 0.5 ? mix(uCol[1], uCol[2], 0.55) : uCol[2], sky, smoothstep(0.05, 0.42, dome));
  if (uLight < 0.5) sky = mix(uCol[3], sky, smoothstep(-0.04, 0.22, dome));
  float a = smoothstep(1.0, 0.60, dome);
  // Two streams, bending in as they rise
  float x = abs(p.x * 2.0 - 1.0), r = h21(id), beat = h21(id + floor(uT * 3.0 + r * 8.0));
  float path = 0.66 + 0.13 * sin(p.y * 3.6 - 0.6) + 0.035 * sin(p.y * 9.0 - uT * 0.9 + sign(p.x - 0.5));
  // Creating: the streams widen from the bottom up as the answer builds
  float grown = smoothstep(0.0, 0.2, min(uB * 0.25, 1.2) - p.y) * uC;
  float wide = 0.085 + 0.07 * uLevel * uS + 0.12 * grown, s = exp(-pow((x - path) / wide, 2.0));
  // Thinking: the arrows race upward in short bursts
  float climb = 0.55 + 0.45 * sin(p.y * 15.0 - uT * (2.2 + 6.0 * uK) + r * 1.6);
  float lit = s * climb * (0.55 + 0.45 * beat) + 0.10 * step(0.80, beat) * exp(-pow((x - path) / 0.34, 2.0));
  // Thinking: a scan line sweeps up the whole frame and lights every arrow it passes
  float scan = fract(p.y * 0.8 - uT * 0.45);
  lit += uK * exp(-pow((scan - 0.5) * 18.0, 2.0)) * (0.35 + 0.65 * beat) * 0.9;
  // Speaking: pulses run up the streams with the voice
  lit += uS * (0.4 + 0.9 * uLevel) * pow(0.5 + 0.5 * sin(p.y * 9.0 - uV * 4.0), 6.0) * exp(-pow((x - path) / 0.20, 2.0));
  vec2 m = (at * 2.0 - uRes) / min(uRes.x, uRes.y) - uMouse;
  lit += 0.7 * uHover * exp(-dot(m, m) * 14.0) * beat;
  lit = clamp(floor(lit * 5.0 + r * 0.6) / 4.0 + 0.10 * exp(-pow((x - path) / 0.40, 2.0)), 0.0, 1.0) * smoothstep(0.0, 8.0, fromBox(at));
  // One arrow on a 9 by 9 grid
  vec2 g = floor(fract(gl_FragCoord.xy / cell) * 9.0) - 1.0;
  float on = 0.0;
  if (g.x >= 0.0 && g.y >= 0.0 && g.x <= 6.0 && g.y <= 6.0) on = max(step(abs(g.x - g.y), 0.5), max(step(5.5, g.y) * step(1.5, g.x), step(5.5, g.x) * step(1.5, g.y)));
  vec3 ink = uLight > 0.5 ? mix(uCol[2], uCol[3], lit) : mix(uCol[2], uCol[3], lit);
  float k = on * lit;
  o = vec4(mix(sky, ink, k) + grain(), 1.0) * max(a, k);
}
`,
  },
];

export function ArrowFieldBackground({ state = "idle", level, colors = COLORS, speed, interactive, className, children }: ShaderBackgroundProps) {
  const ref = useAgentStage({ passes: PASSES, state, level, colors, speed, interactive, behind: true, maxDpr: 2 });
  return (
    <div ref={ref} className={cn("relative isolate overflow-hidden", className)}>
      {children}
    </div>
  );
}
