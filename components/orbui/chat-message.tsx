"use client";

import { AnimatePresence, motion } from "motion/react";
import type { ReactNode } from "react";
import { StreamingText } from "@/components/orbui/streaming-text";
import { TypingIndicator } from "@/components/orbui/typing-indicator";
import { useMotion } from "@/lib/motion";
import { cn } from "@/lib/utils";

export type ChatMessageProps = {
  role: "user" | "assistant";
  /** Message content. For the assistant, pass the reply as a string as it arrives and each new word fades in. */
  children?: ReactNode;
  /** Waiting for the first token: shows typing dots in place of the reply. */
  pending?: boolean;
  /** More text is on its way: shows a caret after the last word. */
  streaming?: boolean;
  /** Replaces the default assistant avatar. */
  avatar?: ReactNode;
  className?: string;
};

export function ChatMessage({ role, children, pending = false, streaming = false, avatar, className }: ChatMessageProps) {
  const m = useMotion();
  const isUser = role === "user";
  // Plain text from the assistant streams word by word; anything richer is shown as given
  const body = !isUser && typeof children === "string" ? <StreamingText text={children} streaming={streaming} /> : children;

  return (
    <motion.div
      className={cn("flex w-full gap-3", isUser ? "justify-end" : "justify-start", className)}
      style={{ transformOrigin: isUser ? "100% 100%" : "0% 100%" }}
      initial={
        m.reduce
          ? { opacity: 0 }
          : {
              opacity: 0,
              y: m.distance.md,
              x: isUser ? m.distance.sm : -m.distance.sm,
              scale: m.spec.scaleFrom,
              filter: m.blur(),
            }
      }
      animate={{ opacity: 1, y: 0, x: 0, scale: 1, filter: m.blur(0) }}
      transition={m.spring("base")}
    >
      {!isUser && (
        <span className="mt-0.5 shrink-0">
          {avatar ?? (
            <motion.span
              aria-hidden
              className="block size-6 rounded-full shadow-bevel"
              style={{ background: "radial-gradient(circle at 35% 30%, var(--orb-3), var(--orb-1) 60%, var(--orb-shade))" }}
              // The avatar breathes while the reply is on its way
              animate={!m.reduce && (pending || streaming) ? { scale: [1, 1.12, 1] } : { scale: 1 }}
              transition={pending || streaming ? { duration: 1.4 * m.scale, repeat: Infinity, ease: "easeInOut" } : m.spring("micro")}
            />
          )}
        </span>
      )}
      <div
        className={cn(
          "max-w-[85%] text-base leading-relaxed",
          isUser ? "rounded-bubble rounded-br-sm bg-bubble-user px-4 py-2.5 text-bubble-user-fg" : "min-h-6 pt-0.5 text-fg-secondary",
        )}
      >
        <AnimatePresence mode="popLayout" initial={false}>
          {pending ? (
            <motion.span key="pending" className="flex h-6 items-center" {...m.swap()}>
              <TypingIndicator />
            </motion.span>
          ) : (
            <motion.div key="body" initial={false} exit={{ opacity: 0, transition: m.tween("fast") }}>
              {body}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </motion.div>
  );
}
