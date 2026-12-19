"use client";

import { useAgentStage, type ShaderBackgroundProps, type StagePass } from "@/lib/agent-stage";
import { cn } from "@/lib/utils";

/* How an image model works, as a place. While it thinks, the landscape falls back into
   coarse noise; as it creates, the noise settles step by step into hills and a sun. */

const COLORS = {
  dark: ["#2438ff", "#ff4b1f", "#ffb73a", "#ffd3e4"],
  light: ["#2438ff", "#ff4b1f", "#ffb02e", "#ffc4dc"],
};

const PASSES: StagePass[] = [
  {
    frag: `
float ridge(float x, float i) {
  float t = uT * 0.012 * (1.0 + i);
  return 0.10 + 0.085 * i + 0.14 * (noise(vec3(x * (1.5 + 0.5 * i) + i * 7.3 + t, i * 3.0, 1.0)) - 0.35) + 0.05 * noise(vec3(x * 6.0 + i * 3.0 + t, i, 4.0)) + uLevel * 0.030 * sin(x * 12.0 - uV * 2.4 + i);
}
// The picture: how much of each ink, and whether there is anything at all. x runs across in heights
vec4 scene(vec2 p, float dice, float dice2) {
  float ink = -1.0, shade = 0.0;
  vec2 s = p - vec2(0.36 + 0.02 * uMouse.x, 0.37 + 0.02 * uMouse.y);
  float sun = length(s);
  if (sun < 0.135) {
    ink = 1.0;
    shade = 0.5 + s.y * 3.0;
  }
  for (float i = 3.0; i >= 0.0; i--) {
    float top = ridge(p.x, i);
    if (p.y < top) {
      float under = (top - p.y) / 0.20, slope = (ridge(p.x + 0.012, i) - ridge(p.x - 0.012, i)) / 0.024;
      ink = 2.0 + i;
      // Lit from the sun's side, darker further down
      shade = clamp(0.62 + slope * 0.9 - under * 0.45 + 0.22 * (noise(vec3(p * vec2(22.0, 46.0), i)) - 0.5), 0.0, 1.0);
    }
  }
  vec3 blue = uCol[0], red = uCol[1], gold = uCol[2], pink = uCol[3], c;
  if (ink < 0.0) {
    // The sky: warm pixels along the horizon, thinning into dark at the top so the words stay clear
    float h = p.y - 0.30, thin = smoothstep(0.75, 0.0, h);
    if (dice > thin * thin * 0.38) return vec4(0.0);
    float k = h + (dice2 - 0.5) * 0.10;
    c = k < 0.04 ? gold : k < 0.10 ? red : mix(blue, vec3(0.02, 0.02, 0.12), smoothstep(0.10, 0.50, k) * 0.6);
    return vec4(c, 1.0);
  }
  float k = shade + (dice - 0.5) * 0.42;
  if (ink < 1.5) c = k > 0.42 ? red : mix(red, gold, 0.85);
  else if (ink < 2.5) c = k < 0.30 ? mix(blue, vec3(0.02, 0.02, 0.12), 0.62) : k < 0.58 ? blue : k < 0.80 ? red : gold;
  else if (ink < 3.5) c = k < 0.36 ? blue : k < 0.60 ? mix(blue, pink, 0.40) : k < 0.80 ? pink : gold;
  else if (ink < 4.5) c = k < 0.32 ? red : k < 0.62 ? gold : pink;
  else c = k < 0.45 ? mix(pink, blue, 0.30) : k < 0.80 ? pink : mix(pink, gold, 0.5);
  if (dice2 > 0.955) c = ink < 3.5 ? gold : pink;
  return vec4(c, 1.0);
}
void main() {
  float grain_ = 1.0, steps = floor(uT * 7.0);
  // How unfinished the picture is: 0 clean, 1 pure noise
  float done = clamp(uB * 0.24, 0.0, 1.0), raw = clamp(uK * 0.92 + uC * (1.0 - done) * 0.95 + uL * 0.16, 0.0, 1.0);
  // Blocks start large and split as the picture settles, each region at its own moment
  float unit = 8.0 * uDpr, big = unit * 4.0;
  vec2 region = floor(gl_FragCoord.xy / big);
  float late = h21(region + 3.0), need = raw * 1.35 - late * 0.35, cell = need > 0.66 ? big : need > 0.30 ? unit * 2.0 : unit;
  vec2 id = floor(gl_FragCoord.xy / cell), at = (id + 0.5) * cell;
  float dice = h21(id + cell), dice2 = h21(id + 91.0 + floor(uT * 0.8 + dice * 9.0)), roll = h21(id + steps * 1.7), roll2 = h21(id + steps * 2.3 + 40.0);
  vec2 p = vec2((at.x / uRes.x - 0.5) * uRes.x / uRes.y, at.y / uRes.y);
  if (uRes.x < uRes.y) p.x = p.x * 1.15 + 0.12;
  vec2 m = (at * 2.0 - uRes) / min(uRes.x, uRes.y) - uMouse;
  need = max(need, uHover * 0.9 * exp(-dot(m, m) * 34.0));
  vec4 c = scene(p, dice, dice2);
  // Noise: the same inks in any order, thick below and thinning upward
  float n = h21(id + 17.0 + steps), thick = smoothstep(0.66 + 0.45 * uK, 0.06, p.y + 0.10 * (noise(vec3(p * 3.0, uT * 0.5)) - 0.5));
  vec3 any = n < 0.34 ? uCol[0] : n < 0.58 ? uCol[1] : n < 0.80 ? uCol[2] : uCol[3];
  vec4 fuzz = vec4(any, step(roll2, thick * 0.92));
  c = roll < need ? fuzz : c;
  float keep = step(fromBox(at), 6.0);
  o = vec4(c.rgb * c.a, c.a) * (1.0 - keep);
}
`,
  },
];

export function DiffusionBackground({ state = "idle", level, colors = COLORS, speed, interactive, className, children }: ShaderBackgroundProps) {
  const ref = useAgentStage({ passes: PASSES, state, level, colors, speed, interactive, behind: true, maxDpr: 2 });
  return (
    <div ref={ref} className={cn("relative isolate overflow-hidden", className)}>
      {children}
    </div>
  );
}
