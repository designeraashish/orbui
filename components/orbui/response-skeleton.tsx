"use client";

import { motion } from "motion/react";
import { useMotion } from "@/lib/motion";
import { cn } from "@/lib/utils";

export type ResponseSkeletonProps = {
  /** Number of placeholder lines. */
  lines?: number;
  className?: string;
};

// Ragged widths read as prose rather than a table
const widths = ["100%", "94%", "86%", "97%", "72%", "58%"];

export function ResponseSkeleton({ lines = 4, className }: ResponseSkeletonProps) {
  const m = useMotion();
  const enter = m.fadeUp(m.distance.sm);

  return (
    <div role="status" aria-label="Loading response" className={cn("flex w-full flex-col gap-2.5", className)}>
      {Array.from({ length: lines }, (_, i) => (
        <motion.span
          key={i}
          className="relative block h-3 overflow-hidden rounded-full bg-skeleton"
          style={{ width: i === lines - 1 ? "55%" : widths[i % widths.length] }}
          initial={enter.initial}
          animate={enter.animate}
          transition={{ ...m.spring("base"), delay: m.stagger(i) }}
        >
          {!m.reduce && (
            <motion.span
              aria-hidden
              className="absolute inset-y-0 w-1/2"
              style={{ background: "linear-gradient(90deg, transparent, var(--skeleton-highlight), transparent)" }}
              initial={{ x: "-100%" }}
              animate={{ x: "250%" }}
              transition={{
                duration: 1.6 * m.scale,
                ease: m.spec.ease.inOut,
                repeat: Infinity,
                delay: m.stagger(i),
              }}
            />
          )}
        </motion.span>
      ))}
    </div>
  );
}
