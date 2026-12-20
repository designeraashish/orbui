/* ============================================================
   AGENT CHARACTER
   What the raymarched Agent Faces share, on top of the Agent
   Stage: the pose (they turn to look, lean in to listen, hop as
   they create), eyes and mouth that change with the state, studio
   lighting and the marcher. A face only says what it is made of:

     float body(vec3 q)          its shape, as a distance
     vec3 surf(q, n, rd, occ)    its material and face
     vec4 aura(float md)         light or fuzz outside the shape
     vec4 shadowTint()           the colour and strength of its shadow
   ============================================================ */

import type { StagePass } from "./agent-stage";

const KIT = `
float gM;
vec3 gP;
float fillW(float d) { float w = max(fwidth(d), 1e-4); return 1.0 - smoothstep(-w, w, d); }
float rbox(vec2 p, vec2 b, float r) { vec2 q = abs(p) - b + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }
float sdRoundBox(vec3 p, vec3 b, float r) { vec3 q = abs(p) - b + r; return length(max(q, 0.0)) + min(max(q.x, max(q.y, q.z)), 0.0) - r; }
float sdEll(vec3 p, vec3 r) { float k0 = length(p / r); float k1 = length(p / (r * r)); return k0 * (k0 - 1.0) / k1; }
float capsule2(vec2 p, float h, float r) { p.y -= clamp(p.y, -h, h); return length(p) - r; }
float sdArc2(vec2 p, float a, float ra, float rb) { vec2 sc = vec2(sin(a), cos(a)); p.x = abs(p.x); return ((sc.y * p.x > sc.x * p.y) ? length(p - sc * ra) : abs(length(p) - ra)) - rb; }
float sdSeg(vec2 p, vec2 a, vec2 b) { vec2 pa = p - a, ba = b - a; return length(pa - ba * clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0)); }
float sdStar5(vec2 p, float r, float rf) { const vec2 k1 = vec2(0.809016994375, -0.587785252292); const vec2 k2 = vec2(-k1.x, k1.y); p.x = abs(p.x); p -= 2.0 * max(dot(k1, p), 0.0) * k1; p -= 2.0 * max(dot(k2, p), 0.0) * k2; p.x = abs(p.x); p.y -= r; vec2 ba = rf * vec2(-k1.y, k1.x) - vec2(0.0, 1.0); float h = clamp(dot(p, ba) / dot(ba, ba), 0.0, r); return length(p - ba * h) * sign(p.y * ba.x - p.x * ba.y); }
float spark4(vec2 p, float s) { s = max(s, 1e-3); vec2 q = abs(p) / s; return (pow(q.x, 0.55) + pow(q.y, 0.55) - 0.95) * s; }
mat3 rotY(float a) { float c = cos(a), s = sin(a); return mat3(c, 0.0, -s, 0.0, 1.0, 0.0, s, 0.0, c); }
mat3 rotX(float a) { float c = cos(a), s = sin(a); return mat3(1.0, 0.0, 0.0, 0.0, c, s, 0.0, -s, c); }

vec2 gaze() {
  vec2 g = vec2(0.30 * sin(uT * 0.45), 0.12 * sin(uT * 0.7 + 1.0));
  g = mix(g, clamp(uMouse, -1.0, 1.0) * 0.7, uHover);
  g = mix(g, vec2(0.0, -0.02), uL);
  vec2 think = vec2(0.60 * sin(uT * 0.9), 0.45);
  vec2 hunt = vec2(0.75 * clamp(sin(uT * 1.7) * 2.5, -1.0, 1.0), -0.05 + 0.08 * sin(uT * 3.1));
  g = mix(g, mix(think, hunt, uR), uK);
  return mix(g, vec2(0.0, 0.2), uC);
}
float blinkK() { float bl = fract(uT * 0.19 + 0.4); return smoothstep(0.0, 0.02, bl) - smoothstep(0.03, 0.07, bl); }
float hop() { float h = fract(uB * 0.9); return uC * 4.0 * h * (1.0 - h); }
float voice() { return uS * uLevel; }
float sW() { return uK * uR; }
float tW() { return uK * (1.0 - uR); }
mat3 rotZ(float a) { float c = cos(a), s = sin(a); return mat3(c, s, 0.0, -s, c, 0.0, 0.0, 0.0, 1.0); }
float sdCylY(vec3 p, float r, float h) { vec2 d = abs(vec2(length(p.xz), p.y)) - vec2(r, h); return min(max(d.x, d.y), 0.0) + length(max(d, 0.0)); }

// World to body space: hops, bobs, turns its front toward its gaze, leans in to listen, squashes and stretches
vec3 pose(vec3 p) {
  vec2 g = gaze();
  p.y -= hop() * 0.20 + 0.025 * sin(uT * 1.4) * (uI + uK) + 0.05 * voice();
  p.z -= 0.14 * uL;
  p = rotX(-g.y * 0.45 + 0.08 * uL) * rotY(g.x * 0.60 + uK * 0.12 * sin(uT * 0.6)) * p;
  float k = 0.12 * voice() - 0.06 * blinkK() + 0.10 * hop() + 0.04 * uL;
  float base = -0.60;
  p.y = (p.y - base) / (1.0 + k) + base;
  p.xz *= 1.0 + 0.5 * k;
  return p;
}

// Eyes in face units. Idle: pills. Listening: big and round. Thinking: narrowed lines looking up. Creating: spinning stars. Speaking: happy arcs.
float eyesD(vec2 uv, float sep) {
  uv -= gaze() * vec2(0.07, 0.05);
  vec2 q = vec2(abs(uv.x) - sep, uv.y);
  float bl = 1.0 - blinkK();
  float idle = capsule2(q, 0.055 * bl + 0.002, 0.042);
  float lis = capsule2(q, 0.03 * bl + 0.002, 0.066);
  float thk = length(vec2(max(abs(q.x) - 0.04, 0.0), q.y - 0.015 + 0.012 * q.x * sign(uv.x))) - 0.022;
  float hunt = capsule2(q, 0.022 * bl + 0.002, 0.058);
  float cre = spark4(rot(uB * 1.6) * q, 0.09);
  float spk = sdArc2(q + vec2(0.0, 0.03), 1.15, 0.062, 0.022);
  float d = idle;
  d = mix(d, lis, uL); d = mix(d, mix(thk, hunt, uR), uK); d = mix(d, cre, uC);
  return mix(d, spk, uS);
}
float mouthD(vec2 uv) {
  vec2 m = uv - vec2(0.0, -0.15) - gaze() * vec2(0.06, 0.04);
  float mo = 0.012 + 0.05 * uLevel;
  return (length(m / vec2(0.05, mo)) - 1.0) * min(0.05, mo) + (1.0 - uS) * 0.4;
}
float faceD(vec2 uv, float sep) { return min(eyesD(uv, sep), mouthD(uv)); }
// Eyes and mouth in ink, with a glossy catchlight in each eye
void paintFace(inout vec3 col, vec2 uv, float sep, vec3 ink, float front) {
  col = mix(col, ink, fillW(faceD(uv, sep)) * front);
  vec2 e = uv - gaze() * vec2(0.07, 0.05);
  float hl = length(vec2(abs(e.x) - sep, e.y) - vec2(-0.014, 0.024)) - 0.013;
  col = mix(col, vec3(1.0), 0.85 * fillW(hl) * fillW(eyesD(uv, sep)) * front * (1.0 - uC) * (1.0 - uS) * (1.0 - tW()));
}

// Studio light: a warm top, a cool floor, one big softbox up left, a strip on the right and a small kicker behind
vec3 env(vec3 r) {
  vec3 c = mix(vec3(0.10, 0.10, 0.13), vec3(0.34, 0.34, 0.40), smoothstep(-0.6, 0.9, r.y));
  c += vec3(0.20, 0.20, 0.22) * smoothstep(-0.15, -0.6, r.y);
  c += vec3(2.4, 2.3, 2.2) * smoothstep(0.86, 0.97, dot(r, normalize(vec3(-0.55, 0.62, 0.56))));
  c += vec3(0.9, 0.95, 1.1) * smoothstep(0.93, 0.985, dot(r, normalize(vec3(0.80, 0.12, 0.58))));
  c += vec3(0.6) * smoothstep(0.95, 0.99, dot(r, normalize(vec3(0.2, 0.9, -0.4))));
  return c;
}
const vec3 KEY = vec3(-0.50, 0.70, 0.55);
// base colour, gloss 0 matte to 1 lacquer, sss how much light soaks through, rim a coloured edge light, occ ambient occlusion
vec3 shade(vec3 base, vec3 n, vec3 rd, float gloss, float sss, vec3 rim, float occ) {
  vec3 L = normalize(KEY);
  float ndl = dot(n, L);
  float ndv = max(dot(n, -rd), 0.0);
  float w = 0.25 + 0.6 * sss;
  float dif = clamp((ndl + w) / (1.0 + w), 0.0, 1.0);
  vec3 deep = clamp(base * base * 1.7, 0.0, 1.0);
  vec3 col = base * vec3(1.0, 0.97, 0.93) * dif * 1.05;
  col += deep * sss * 0.55 * smoothstep(-0.5, 0.25, ndl) * (1.0 - dif);
  col += base * mix(vec3(0.16, 0.17, 0.24), vec3(0.34, 0.34, 0.40), n.y * 0.5 + 0.5) * occ;
  col += deep * 0.22 * smoothstep(0.1, -0.9, n.y);
  col *= mix(1.0, occ, 0.6);
  float fre = 0.04 + 0.96 * pow(1.0 - ndv, 5.0);
  col += env(reflect(rd, n)) * fre * mix(0.18, 0.9, gloss);
  col += env(reflect(rd, n)) * 0.06 * gloss;
  col += vec3(1.0, 0.98, 0.95) * pow(max(dot(n, normalize(L - rd)), 0.0), mix(20.0, 260.0, gloss)) * mix(0.15, 1.8, gloss);
  col += rim * pow(1.0 - ndv, 3.0) * 1.3;
  return col;
}
`;

const MARCH = `
float map(vec3 p) { return body(pose(p)) * 0.8; }
vec3 calcN(vec3 p) {
  const vec2 k = vec2(1.0, -1.0); float h = 0.0015;
  return normalize(k.xyy * map(p + k.xyy * h) + k.yyx * map(p + k.yyx * h) + k.yxy * map(p + k.yxy * h) + k.xxx * map(p + k.xxx * h));
}
float calcAO(vec3 p, vec3 n) { float o = 0.0, s = 1.0; for (int i = 1; i <= 4; i++) { float h = 0.05 * float(i); o += (h - map(p + n * h)) * s; s *= 0.6; } return clamp(1.0 - 2.2 * o, 0.0, 1.0); }
void main() {
  vec3 ro = vec3(0.0, 0.0, 3.0);
  vec3 rd = normalize(vec3(v * 0.33, -1.0));
  float t = 1.8, md = 1e3, mt = 1.8;
  for (int i = 0; i < 90; i++) {
    float d = map(ro + rd * t);
    if (d < md) { md = d; mt = t; }
    if (d < 0.0006 || t > 4.6) break;
    t += d;
  }
  float pw = 2.6 / min(uRes.x, uRes.y);
  float a = 1.0 - smoothstep(0.0, pw, md);
  vec3 col = vec3(0.0);
  if (a > 0.0) {
    vec3 p = ro + rd * mt;
    vec3 n = calcN(p);
    float ao = calcAO(p, n);
    vec3 q = pose(p);
    body(q);
    col = surf(q, n, rd, ao);
    col = clamp((col * (2.51 * col + 0.03)) / (col * (2.43 * col + 0.59) + 0.14), 0.0, 1.0);
  }
  vec4 au = aura(md) * (1.0 - smoothstep(0.62, 0.98, length(v)));
  float hy = hop() * 0.20;
  vec2 sp = (v - vec2(0.0, -0.80)) / vec2(0.48 * (1.0 - hy), 0.07 * (1.0 - hy));
  vec4 st = shadowTint();
  float sh = st.a * (1.0 - smoothstep(0.0, 1.0, length(sp))) * (1.0 - 2.5 * hy);
  vec3 under = st.rgb * sh + au.rgb;
  float ua = clamp(sh + au.a, 0.0, 1.0);
  o = vec4(col * a + under * (1.0 - a), a + ua * (1.0 - a));
}
`;

/** For a face with nothing outside its shape. */
export const NO_AURA = `vec4 aura(float md) { return vec4(0.0); }`;

/** One face's shader, ready for `useAgentStage`. */
export const character = (body: string): StagePass[] => [{ frag: KIT + body + MARCH }];
