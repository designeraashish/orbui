"use client";

import { useAgentStage, type AgentFaceProps, type StagePass } from "@/lib/agent-stage";
import { cn } from "@/lib/utils";

export type JellyfishProps = AgentFaceProps;

/* The bell is a surface drawn as ribs and rings; the arms hang from its rim and follow
   its movement a little late. */

const JELLY = `
float squeeze(float lag) {
  float q = 0.5 + 0.5 * sin(uT * 1.9 - lag);
  return pow(q, 2.2) * (0.75 + 0.2 * uK) * (1.0 - uS) + uS * (0.12 + 0.95 * uLevel);
}
vec3 bell(float a, float phi) {
  float c = squeeze(a * 1.3);
  float r = 0.60 * sin(min(a, 1.0) * 1.72) * (1.0 - 0.34 * c * smoothstep(0.15, 1.0, a) + 0.16 * uL * a);
  float y = 0.44 * cos(a * 1.50) - 0.02 + 0.10 * c * (1.0 - a) - 0.05 * uL * a;
  r *= 1.+.06*sin(phi*6.+uT)*uI+.12*uL*uLevel+.05*uS*sin(a*21.-uV*6.);
  r += 0.016 * a * a * sin(phi * 16.0);
  return vec3(cos(phi) * r, y, sin(phi) * r);
}
vec3 sway(vec3 p) {
  p.y += 0.28 + 0.05 * sin(uT * 1.9 - 0.8) * (1.0 - uS * 0.6);
  p.x += 0.05 * sin(uT * 0.45);
  p.xz = rot(uT * 0.12) * p.xz;
  p.xy = rot(0.20 * sin(uT * 0.33) + 0.38 * uK * uR * sin(uT) + uMouse.x * 0.35) * p.xy;
  p.yz = rot(0.40 - uMouse.y * 0.3) * p.yz;
  return p;
}
`;

const PASSES: StagePass[] = [
  {
    mode: "strip",
    count: 2 * 60,
    instances: 150,
    vert: `
${JELLY}

out float vA;
void main() {
  float u = float(gl_VertexID / 2) / 59.0, side = (gl_VertexID & 1) == 0 ? -1.0 : 1.0;
  vec3 p, q;
  float a, w = 0.0032, e = 0.01;
  if (gl_InstanceID < 120) {
    float phi = float(gl_InstanceID) / 120.0 * TAU;
    float long_ = gl_InstanceID % 4 == 0 ? 1.0 : 0.93;
    p = bell(u * long_, phi);
    q = bell(u * long_ + e, phi);
    vec3 n = normalize(p * vec3(1.0, 1.5, 1.0) + 1e-4);
    n = sway(n) - sway(vec3(0.0));
    float edge = 1.0 - abs(n.z);
    a = (0.05 + 0.62 * pow(edge, 2.2) + (gl_InstanceID % 15 == 0 ? 0.38 * sin(u * PI) : 0.0)) * (0.55 + 0.6 * u);
    float run = pow(0.5 + 0.5 * cos(u * 5.0 - uT * 3.2), 10.0);
    a += 0.35 * run * (uK + 0.35) * (n.z > 0.0 ? 1.0 : 0.3);
  } else {
    float k = float(gl_InstanceID - 120) / 29.0, phi = u * TAU;
    float at_ = mix(0.2, 1.0, pow(k, 0.7));
    p = bell(at_, phi);
    q = bell(at_, phi + 0.05);
    a = 0.06 + 0.30 * pow(k, 6.0) + 0.10 * float(gl_InstanceID % 5 == 0);
    w = 0.0028 + 0.003 * pow(k, 12.0);
  }
  p = sway(p);
  q = sway(q);
  float pulse = tapWave(p.xy);
  p.xz *= 1.0 + 0.12 * pulse;
  q.xz *= 1.0 + 0.12 * tapWave(q.xy);
  vec4 c = cam(p), d = cam(q);
  vec2 t = normalize((d.xy / d.w - c.xy / c.w) / uFit + 1e-6);
  c.xy += vec2(-t.y, t.x) * side * w * uFit * c.w;
  gl_Position = c;
  vA = (a + pulse * 0.42) * (0.78 + 0.5 * smoothstep(-0.5, 0.5, p.z));
}
`,
    frag: `
in float vA;
void main() {
  float a = min(vA * (uLight > 0.5 ? 1.15 : 1.0), 1.0);
  vec2 p = gl_FragCoord.xy / uRes;
  float phase = 5.*p.y+1.3*sin(uT*.65)+uS*2.*uLevel;
  vec3 gel = .55+.45*cos(vec3(2.4,4.2,5.25)+phase);
  gel = mix(gel,vec3(.33,1.,.92),uL);
  gel += uC*.32*sin(phase*3.-uB*5.);
  vec3 ink = uTint.r+uTint.g+uTint.b>2.99 ? mix(gel,vec3(1.),.22)*mix(1.,.56,uLight) : uInk;
  a=min(1.,a*(1.52+.46*uLevel));
  o=vec4(ink*a,a);
}
`,
  },
  {
    mode: "strip",
    count: 2 * 90,
    instances: 46,
    vert: `
${JELLY}

out float vA;
vec3 arm(int i, float s) {
  bool thick = i >= 40;
  float phi = thick ? float(i - 40) / 6.0 * TAU + 0.3 : float(i) / 40.0 * TAU, r1 = rnd(i, 5);
  float lag = 1.3 + s * 3.2;
  float c = squeeze(lag);
  vec3 root = thick ? vec3(cos(phi) * 0.10, 0.16, sin(phi) * 0.10) : bell(1.0, phi);
  float len = thick ? 0.80 : (0.92 + 0.40 * r1);
  vec2 out_ = vec2(cos(phi), sin(phi));
  float spread = (0.05 + 0.28 * uL + 0.10 * c - 0.20 * uC) * s;
  vec3 p = root;
  p.xz += out_ * spread;
  p.xz = rot(s*s*3.4*uK*(1.-uR))*p.xz;
  p.x += .21*uK*uR*s*sin(uT*1.6-s*2.);
  p.y -= len * s * (1.0 - 0.10 * c);
  float wav = (thick ? 0.085 : 0.06) * s * (1.0 + 0.6 * uK);
  p.x += wav * sin(s * 7.0 - uT * 2.1 + phi * 2.0 + r1 * 3.0);
  p.z += wav * cos(s * 6.0 - uT * 1.8 + phi * 3.0);
  if (thick) p.x += 0.018 * sin(s * 42.0 - uT * 3.0);
  // Creating: the arms wind together into one cord
  p.xz = mix(p.xz, rot(s * 9.0 - uT * 1.2) * out_ * 0.16 * (1.0 - 0.5 * s), uC * smoothstep(0.05, 0.6, s));
  return p;
}
void main() {
  int i = gl_InstanceID;
  float s = float(gl_VertexID / 2) / 89.0, side = (gl_VertexID & 1) == 0 ? -1.0 : 1.0;
  vec3 p = sway(arm(i, s)), q = sway(arm(i, s + 0.01));
  float pulse = tapWave(p.xy);
  p.xz *= 1.0 + 0.12 * pulse;
  q.xz *= 1.0 + 0.12 * tapWave(q.xy);
  vec4 c = cam(p), d = cam(q);
  vec2 t = normalize((d.xy / d.w - c.xy / c.w) / uFit + 1e-6);
  bool thick = i >= 40;
  float w = thick ? 0.014 * (1.0 - s) * (0.7 + 0.3 * sin(s * 42.0 - uT * 3.0)) : 0.0034 * (1.0 - 0.6 * s);
  c.xy += vec2(-t.y, t.x) * side * w * uFit * c.w;
  gl_Position = c;
  float bead = pow(0.5 + 0.5 * cos(s * 16.0 + uT * 3.0 + rnd(i, 8) * TAU), 24.0);
  vA = (thick ? 0.26 : 0.46) * (1.0 + 2.5 * pulse) * (1.0 - s) * (1.0 - s * 0.3) + bead * (0.25 + 0.65 * uC) * (1.0 - s) ;
}
`,
    frag: `
in float vA;
void main() {
  float a = min(vA, 1.0);
  vec2 p = gl_FragCoord.xy / uRes;
  float phase = 5.*p.y+1.3*sin(uT*.65)+uS*2.*uLevel;
  vec3 gel = .55+.45*cos(vec3(2.4,4.2,5.25)+phase);
  gel = mix(gel,vec3(.33,1.,.92),uL);
  gel += uC*.32*sin(phase*3.-uB*5.);
  vec3 ink = uTint.r+uTint.g+uTint.b>2.99 ? mix(gel,vec3(1.),.22)*mix(1.,.56,uLight) : uInk;
  a=min(1.,a*(1.52+.46*uLevel));
  o=vec4(ink*a,a);
}
`,
  },
];

export function Jellyfish({ state = "idle", level, size = 320, interactive = true, className }: JellyfishProps) {
  const stage = useAgentStage({ passes: PASSES, state, level, interactive });
  return <div ref={stage} role="img" aria-label={`AI agent, ${state}`} className={cn("relative aspect-square shrink-0 select-none", className)} style={{ width: size }} />;
}
