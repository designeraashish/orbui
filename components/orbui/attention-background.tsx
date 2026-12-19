"use client";

import { useAgentStage, type ShaderBackgroundProps, type StagePass } from "@/lib/agent-stage";
import { cn } from "@/lib/utils";

/* What a model does with your words: it looks. A field of cells rests, lights up where
   attention falls, and passes a question outward from the prompt box. */

const COLORS = {
  dark: ["#1d1d1f", "#5c5c63", "#e9e9ec", "#ff5a1f"],
  light: ["#ececee", "#b4b4ba", "#26262a", "#ff4a12"],
};

const PASSES: StagePass[] = [
  {
    frag: `
void main() {
  float cell = 15.0 * uDpr;
  vec2 id = floor(gl_FragCoord.xy / cell), at = (id + 0.5) * cell, f = (gl_FragCoord.xy - at) / cell;
  vec2 q = (at * 2.0 - uRes) / min(uRes.x, uRes.y);
  float d = fromBox(at), r = h21(id), r2 = h21(id + 57.0), css = min(uRes.x, uRes.y) / uDpr;
  // Each cell keeps its own slow clock, so nothing moves in step
  float beat = floor(uT * 2.2 + r * 7.0), dice = h21(id + beat * 3.1);

  // At rest: a few places hold its interest, in clusters with ragged edges
  float n = noise(vec3(id * 0.085, uT * 0.10)) * 0.72 + noise(vec3(id * 0.23, uT * 0.16 + 5.0)) * 0.28;
  float rest = smoothstep(0.58, 0.86, n + (dice - 0.5) * 0.10);
  // Thinking: rings leave the box, thinning as they go, and leave sparks behind
  float ring = fract(uT * 0.30) * 1.0, reach = css * 1.15, think = 0.0;
  for (int i = 0; i < 3; i++) {
    float k = fract(uT * 0.22 + float(i) / 3.0), gap = (d - k * reach) / (26.0 + 90.0 * k);
    think += exp(-gap * gap) * (1.0 - k) * step(0.15 + 0.55 * k, dice) * 1.25;
  }
  think += step(0.955, dice) * exp(-d / (css * 0.55));
  // Creating: the answer grows out of the box, cell by cell, and stays
  float grown = min(uB * 0.22, 1.0) * css * 0.62, make = smoothstep(grown, grown - 130.0, d + (r - 0.5) * 120.0) * (0.45 + 0.55 * r2);
  // Speaking: the voice runs outward as bands
  float say = (0.5 + 0.5 * sin(d * 0.045 - uV * 3.2)) * exp(-d / (css * (0.22 + 0.55 * uLevel))) * (0.35 + 1.5 * uLevel) * (0.6 + 0.4 * r2);
  // Listening: it leans in, and the ring closes toward the box
  float hear = exp(-pow((d - css * (0.10 + 0.22 * (1.0 - uLevel))) / 34.0, 2.0)) * step(0.35, r);

  float a = rest * (uI + 0.35 * (1.0 - uI)) + think * uK + make * uC + say * uS + hear * uL;
  vec2 m = q - uMouse;
  a += uHover * exp(-dot(m, m) * 16.0) * (0.35 + 0.65 * dice);
  // The hero overlay keeps the words readable, so the field runs behind them too
  a = clamp(a, 0.0, 1.0) * smoothstep(-2.0, 10.0, d);
  // Five steps and no in-between, like a heat map
  a = floor(a * 5.0 + dice * 0.35) / 5.0;
  float size = mix(0.10, 0.43, smoothstep(0.0, 0.8, a)), e = max(abs(f.x), abs(f.y)) - size, on = clamp(0.5 - e * cell, 0.0, 1.0);
  vec3 c = mix(mix(uCol[0], uCol[1], smoothstep(0.0, 0.45, a)), uCol[2], smoothstep(0.35, 0.85, a));
  float hot = step(0.79, a) * step(0.52 - 0.22 * (uK + uC + uS), r2);
  c = mix(c, uCol[3], hot);
  on *= step(0.5, d / 10.0 + 0.5);
  o = vec4(c * on, on);
}
`,
  },
];

export function AttentionBackground({ state = "idle", level, colors = COLORS, speed, interactive, className, children }: ShaderBackgroundProps) {
  const ref = useAgentStage({ passes: PASSES, state, level, colors, speed, interactive, behind: true, maxDpr: 2 });
  return (
    <div ref={ref} className={cn("relative isolate overflow-hidden", className)}>
      {children}
    </div>
  );
}
