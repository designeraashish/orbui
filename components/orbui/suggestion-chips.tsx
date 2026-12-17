"use client";

import { motion } from "motion/react";
import type { ReactNode } from "react";
import { useMotion } from "@/lib/motion";
import { cn } from "@/lib/utils";

export type Suggestion = string | { label: string; icon?: ReactNode };

export type SuggestionChipsProps = {
  suggestions: Suggestion[];
  onSelect?: (label: string) => void;
  className?: string;
};

export function SuggestionChips({ suggestions, onSelect, className }: SuggestionChipsProps) {
  const m = useMotion();

  return (
    <div className={cn("flex flex-wrap justify-center gap-2", className)}>
      {suggestions.map((s, i) => {
        const { label, icon } = typeof s === "string" ? { label: s, icon: undefined } : s;
        const enter = m.fadeUp(m.distance.md);
        // The staggered entrance lives on a wrapper, so its delay never holds back hover or press
        return (
          <motion.span
            key={label}
            className="inline-flex"
            initial={enter.initial}
            animate={enter.animate}
            transition={{ ...m.spring("base"), delay: m.stagger(i) }}
          >
            <motion.button
              type="button"
              onClick={() => onSelect?.(label)}
              whileHover={m.reduce ? undefined : { y: -m.distance.sm / 2 }}
              whileTap={m.press}
              transition={m.spring("micro")}
              className="transition-ui inline-flex h-control items-center gap-2 rounded-chip bg-chip px-4 text-sm text-chip-fg shadow-bevel hover:bg-chip-hover hover:text-chip-fg-hover hover:shadow-bevel-hover"
            >
              {icon}
              {label}
            </motion.button>
          </motion.span>
        );
      })}
    </div>
  );
}
