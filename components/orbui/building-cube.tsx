"use client";

import { useMemo } from "react";
import { dot, drawMix, project, rotate, useDotCanvas, useStateMix, voiceLevel, type LoaderState, type Vec3 } from "@/lib/dots";
import { cn } from "@/lib/utils";

export type BuildingCubeProps = {
  /** Size in px. */
  size?: number;
  /** Dots per edge of the lattice. */
  grid?: number;
  /** Seconds for one full build. */
  cycle?: number;
  /** What the agent is doing. Leave it out for the plain build: the cube assembles layer by layer, then rebuilds. */
  state?: LoaderState;
  className?: string;
};

const ease = (t: number) => 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 3);
const SCALE = 0.62;
const PITCH = -0.55;

type Cell = { p: Vec3; layer: number; order: number; face: number };

/** A dotted cube that assembles layer by layer while it turns, then rebuilds: building. */
export function BuildingCube({ size = 32, grid = 5, cycle = 3.6, state, className }: BuildingCubeProps) {
  const mix = useStateMix<LoaderState>(state, "creating");
  const cells = useMemo(() => {
    const list: Cell[] = [];
    for (let y = 0; y < grid; y++)
      for (let z = 0; z < grid; z++)
        for (let x = 0; x < grid; x++) {
          const surface = x === 0 || y === 0 || z === 0 || x === grid - 1 || y === grid - 1 || z === grid - 1;
          if (!surface) continue;
          const c = (v: number) => (v / (grid - 1)) * 2 - 1;
          const p: Vec3 = [c(x), c(y), c(z)];
          // Which face the dot belongs to (edges go to the first): 0–2 the + side of x/y/z, 3–5 the – side
          const axis = [0, 1, 2].find((a) => Math.abs(p[a]) === 1) ?? 0;
          list.push({ p, layer: y, order: (x + z) / (2 * (grid - 1)), face: axis + (p[axis] < 0 ? 3 : 0) });
        }
    return list;
  }, [grid]);

  const ref = useDotCanvas(
    ({ ctx, time, delta, size: s, ink }) => {
      const r = Math.max(0.6, s / 52);

      /** The finished cube, each dot nudged and lit by the state. `look` can move the dot (in cube units) and sets its light. */
      const cube = (yaw: number, roll: number, look: (c: Cell) => { at?: Vec3; lit: number }) => {
        const drawn = cells
          .map((c) => {
            const { at = c.p, lit } = look(c);
            const q = rotate([at[0] * SCALE, at[1] * SCALE, at[2] * SCALE], PITCH, yaw, roll);
            return { ...project(q, s), lit };
          })
          .sort((a, b) => a.depth - b.depth);
        for (const d of drawn) dot(ctx, d.x, d.y, r * d.scale * (1 + d.lit * 0.45), ink, (0.22 + d.depth * 0.7) * (0.55 + d.lit * 0.6));
      };

      drawMix(ctx, mix(delta), (mode) => {
        if (mode === "creating") return build();

        if (mode === "listening") {
          // A shell of light closes in from the corners to the face centres, and the cube draws in with the voice
          const v = voiceLevel(time);
          const wave = 1 - ((time * 0.6) % 1) * 0.5;
          const shrink = 1 - v * 0.1;
          cube(time * 0.3 + Math.PI / 4, 0, ({ p }) => {
            const lit = Math.exp(-(((Math.hypot(p[0], p[1], p[2]) / Math.sqrt(3) - wave) * 9) ** 2)) * (0.3 + 0.7 * v);
            const k = shrink * (1 - lit * 0.08);
            return { at: [p[0] * k, p[1] * k, p[2] * k], lit };
          });
        } else if (mode === "thinking") {
          // The whole cube rocks gently like a balance while a band of light goes slowly round its sides
          const a = time * 1.1;
          cube(time * 0.25 + Math.PI / 4, Math.sin(time * 0.8) * 0.1, ({ p }) => {
            const diff = Math.atan2(p[2], p[0]) - a;
            const wrapped = Math.atan2(Math.sin(diff), Math.cos(diff));
            return { lit: Math.exp(-((wrapped * 1.6) ** 2)) };
          });
        } else if (mode === "searching") {
          // The cube swings to look left and right while a plane of light scans back and forth through it
          const scan = Math.sin(time * 2.2) * 1.15;
          cube(Math.PI / 4 + Math.sin(time * 1.1) * 0.9, 0, ({ p }) => ({ lit: Math.exp(-(((p[0] - scan) * 2.6) ** 2)) }));
        } else {
          // Speaking: each face pushes outward in turn with the voice, like a speaker cone
          const v = voiceLevel(time);
          cube(time * 0.6 + Math.PI / 4, 0, ({ p, face }) => {
            const push = v * (0.5 + 0.5 * Math.sin(time * 8 + face * 1.9));
            const axis = face % 3;
            const at: Vec3 = [p[0], p[1], p[2]];
            at[axis] += Math.sign(p[axis]) * push * 0.22;
            return { at, lit: push };
          });
        }
      });

      function build() {
        const t = (time % cycle) / cycle;
        // Build for 70% of the cycle, hold, then fade the whole cube out to restart
        const fadeOut = t > 0.9 ? 1 - (t - 0.9) / 0.1 : 1;
        const yaw = time * 0.6 + Math.PI / 4;

        // Back-to-front so nearer dots draw over farther ones
        const drawn = cells
          .map(({ p, layer, order }) => {
            const start = (layer / grid) * 0.62 + order * 0.1;
            const k = ease((t - start) / 0.14);
            // Each dot drops into place from above its slot
            const placed: Vec3 = [p[0] * SCALE, p[1] * SCALE + (1 - k) * 0.7, p[2] * SCALE];
            const q = rotate(placed, PITCH, yaw);
            return { ...project(q, s), k };
          })
          .sort((a, b) => a.depth - b.depth);

        for (const d of drawn) {
          dot(ctx, d.x, d.y, r * d.scale, ink, d.k * fadeOut * (0.22 + d.depth * 0.7));
        }
      }
    },
    // Reduced motion: hold the finished cube, not a frame caught mid-build
    { stillTime: cycle * 0.8, redrawKey: state },
  );

  return <canvas ref={ref} aria-hidden className={cn("block shrink-0", className)} style={{ width: size, height: size }} />;
}
