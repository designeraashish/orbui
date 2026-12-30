"use client";

import { useAgentStage, type AgentFaceProps, type StagePass } from "@/lib/agent-stage";
import { cn } from "@/lib/utils";

export type FurBallProps = AgentFaceProps & {
  /** The picture the fur takes its colours from while creating. Same-origin or CORS-enabled. */
  image?: string;
};

/* Every hair is a ribbon of eight steps, bent by gravity, wind, its neighbours and
   the voice, and lit along its length the way real hair is. */

const PASSES: StagePass[] = [
  { frag: `
void main() {
  float r = length(v);
  float a = 1.0 - smoothstep(0.50, 0.515, r);
  o = vec4(clay(uLight > 0.5 ? 0.18 : 0.02) * a, a);
}
` },
  {
    depth: true,
    mode: "strip",
    count: 16,
    instances: 26000,
    vert: `
out vec3 vC;
void main() {
  int i = gl_InstanceID;
  float fi = (float(i) + 0.5) / 26000.0;
  float y = 1.0 - 2.0 * fi, rr = sqrt(1.0 - y * y), a = float(i) * 2.39996323;
  vec3 n = vec3(cos(a) * rr, y, sin(a) * rr);
  if (n.z < -0.35) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    return;
  }
  float s = float(gl_VertexID / 2) / 7.0, side = (gl_VertexID & 1) == 0 ? -1.0 : 1.0;
  float r1 = rnd(i, 1), r2 = rnd(i, 2);
  // Clumps: neighbours lean toward a shared point
  vec3 cell = floor(n * 6.5 + 0.5) / 6.5 - n;
  vec3 wind = vec3(noise(n * 2.4 + vec3(0, uT * 0.5, 0)), noise(n * 2.4 + vec3(9, uT * 0.4, 3)), noise(n * 2.4 + vec3(4, 7, uT * 0.45))) - 0.5;
  float ripple = sin(acos(clamp(n.z, -1.0, 1.0)) * 9.0 - uV * 3.2);
  vec3 around = normalize(cross(vec3(0.25, 1.0, 0.15), n) + 1e-4);
  wind.x += uK * uR * 1.8 * exp(-9.0 * pow(abs(n.x - sin(uT)), 2.0));
  vec3 bend = vec3(0.0, -0.62, 0.0) * (1.0 - 0.75 * uL) + wind * (1.0 + 1.1 * uS) + cell * 1.5 + around * uK * 1.75 + (vec3(r1, r2, rnd(i, 3)) - 0.5) * 0.45;
  vec2 m = n.xy * 0.62 - uMouse;
  bend += vec3(m, 0.0) * 2.6 * uHover * exp(-dot(m, m) * 9.0);
  bend += n * ripple * 0.55 * uLevel;
  float len = 0.34 * (0.72 + 0.5 * r1) * (1.0 + 0.16 * uL + 0.30 * uLevel * ripple - 0.10 * uK);
  float plume = .5+.5*sin(atan(n.x,n.z)*5.+n.y*4.-uT*1.5);
  len *= 1.0 + .10*uI*plume + .22*uK*(1.-uR)*(plume-.5)
    + .12*uC*cos(n.y*14.-uB*5.) + .14*uS*uLevel;
  float brush = tapWave(n.xy * 0.68);
  len *= 1.0 + 0.25 * brush;
  vec3 tip = normalize(n + bend * s * 0.62);
  vec3 p = n * 0.46 + tip * len * s;
  vec3 t = normalize(n + bend * s * 1.15);
  vec3 w = normalize(cross(t, vec3(0, 0, 1)) + 1e-4);
  p += w * side * 0.0062 * (1.0 - s * 0.9);
  p.y += 0.02 * sin(uT * 1.1);
  gl_Position = cam(p);
  float lit = max(dot(normalize(n + t * 0.5), normalize(SUN)), 0.0);
  // Light along a strand (Kajiya-Kay)
  float kk = pow(sqrt(max(1.0 - pow(dot(t, normalize(SUN + vec3(0, 0, 1))), 2.0), 0.0)), 26.0);
  float tone = (0.06 + 0.94 * pow(s, 1.1)) * (0.16 + 0.78 * lit + 0.10 * r2) + 0.30 * kk * s * lit;
  tone += (0.18 * kk + 0.28 * brush) * s;
  vec3 plain = clay(uLight > 0.5 ? 0.12 + tone * 0.98 : tone);
  if (uTint.r + uTint.g + uTint.b > 2.99) {
    vec3 dye = mix(vec3(0.16, 0.05, 0.19), vec3(0.97, 0.085, 0.21), smoothstep(-0.9, 0.65, n.y - n.x));
    dye=mix(dye,vec3(.98,.42,.094),uL*uLevel*(.5+.5*ripple));
    dye=mix(dye,vec3(.28,.48,.99),uK*uR*exp(-8.*abs(n.x-sin(uT))));
    dye+=vec3(.58,.18,.14)*uS*uLevel*plume;
    plain = dye * (0.16 + 1.22 * tone) + vec3(0.33, 0.42, 0.62) * kk * s * (0.3 + 0.7 * lit);
  }
  vec3 own = pic(n.xy * 0.5 + 0.5) * (0.25 + 1.25 * s * (0.45 + 0.75 * lit));
  vC = mix(plain, own, uC * uPic);
}
`,
    frag: `
in vec3 vC;
void main() { o = vec4(vC, 1.0); }
`,
  },
];

export function FurBall({ state = "idle", level, image, size = 320, interactive = true, className }: FurBallProps) {
  const stage = useAgentStage({ passes: PASSES, state, level, image, interactive });
  return <div ref={stage} role="img" aria-label={`AI agent, ${state}`} className={cn("relative aspect-square shrink-0 select-none", className)} style={{ width: size }} />;
}
