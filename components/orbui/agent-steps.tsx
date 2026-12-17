"use client";

import { AnimatePresence, motion } from "motion/react";
import { useMotion } from "@/lib/motion";
import { cn } from "@/lib/utils";

export type AgentStep = {
  id: string;
  title: string;
  /** Shown only while the step is active. */
  description?: string;
  status: "pending" | "active" | "done";
};

export type AgentStepsProps = {
  steps: AgentStep[];
  className?: string;
};

export function AgentSteps({ steps, className }: AgentStepsProps) {
  const m = useMotion();

  return (
    <ol className={cn("text-sm", className)}>
      {steps.map((step, i) => (
        <li key={step.id} className="relative flex gap-3 pb-5 last:pb-0">
          {i < steps.length - 1 && (
            <span aria-hidden className="absolute bottom-1 left-[9px] top-6 w-px overflow-hidden bg-line">
              <motion.span
                className="absolute inset-0 origin-top bg-fill-contrast"
                initial={false}
                animate={{ scaleY: step.status === "done" ? 1 : 0 }}
                transition={m.tween("slow", "inOut")}
              />
            </span>
          )}
          <StepIndicator status={step.status} />
          <div className="min-w-0 flex-1 pt-px">
            <p className={cn("transition-ui", step.status === "pending" ? "text-fg-muted" : "text-fg")}>
              {step.title}
              <span className="sr-only">
                {step.status === "done" ? " (done)" : step.status === "active" ? " (in progress)" : ""}
              </span>
            </p>
            <AnimatePresence initial={false}>
              {step.status === "active" && step.description && (
                <motion.div className="overflow-hidden" {...m.collapse()}>
                  <p className="pt-1 text-xs leading-relaxed text-fg-muted">{step.description}</p>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </li>
      ))}
    </ol>
  );
}

function StepIndicator({ status }: { status: AgentStep["status"] }) {
  const m = useMotion();
  const pop = m.pop();

  return (
    <span className="relative grid size-[19px] shrink-0 place-items-center">
      <AnimatePresence mode="popLayout" initial={false}>
        {status === "pending" && (
          <motion.span key="pending" className="size-[15px] rounded-full border-[1.5px] border-line-strong" {...pop} />
        )}
        {status === "active" && (
          <motion.span key="active" className="relative grid size-[15px] place-items-center" {...pop}>
            <motion.span
              className="absolute inset-0 rounded-full bg-accent-glow"
              animate={{ scale: m.reduce ? 1 : [1, 1.9], opacity: [0.9, 0] }}
              transition={{ duration: 1.4 * m.scale, ease: m.spec.ease.out, repeat: Infinity }}
            />
            <span className="size-[9px] rounded-full bg-accent" />
          </motion.span>
        )}
        {status === "done" && (
          <motion.svg key="done" viewBox="0 0 16 16" className="size-[17px] text-fg" {...pop}>
            <circle cx="8" cy="8" r="7.5" fill="currentColor" />
            <motion.path
              d="M5 8.2l2 2 4-4.2"
              fill="none"
              stroke="var(--surface-app)"
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeLinejoin="round"
              initial={{ pathLength: 0 }}
              animate={{ pathLength: 1 }}
              transition={{ ...m.tween("slow"), delay: m.stagger(1) }}
            />
          </motion.svg>
        )}
      </AnimatePresence>
    </span>
  );
}
