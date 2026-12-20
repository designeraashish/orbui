"use client";

import { motion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { AnswerCard, AnswerCheck, AnswerHead, AnswerIcon, AnswerSlot, useAnswer, type AnswerProps } from "@/components/orbui/answer-card";
import { useMotion } from "@/lib/motion";
import { cn } from "@/lib/utils";
import { icons } from "@/lib/icons";

export type QuestionOption = { id: string; label: string; hint?: string };
/** `id` is the option's, or "other" when the person typed their own. */
export type QuestionAnswer = { id: string; label: string };

export type QuestionCardProps = AnswerProps<QuestionAnswer> & {
  question: string;
  options: QuestionOption[];
  /** Offers a row to type into. */
  other?: boolean;
  /** Number keys pick an option from anywhere on the page. Use it on one card at a time. */
  shortcuts?: boolean;
};

/** How long the picked row stays lit before the card folds. Picking another one in that time is fine. */
const HOLD_MS = 420;

/** The agent asks one thing. One press answers it. */
export function QuestionCard({ status = "ready", question, options, other = true, shortcuts = false, answer: given, onAnswer, locked, className }: QuestionCardProps) {
  const m = useMotion();
  const [answer, setAnswer] = useAnswer(given, onAnswer);
  const ready = status === "ready";
  const [lit, setLit] = useState<string | null>(null);
  const [typing, setTyping] = useState(false);
  const [text, setText] = useState("");
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  const pick = (o: QuestionOption) => {
    clearTimeout(timer.current);
    setLit(o.id);
    timer.current = setTimeout(() => setAnswer({ id: o.id, label: o.label }), m.reduce ? 0 : m.ms(HOLD_MS));
  };

  const listening = shortcuts && ready && answer === null;
  const onKey = useRef<(n: number) => void>(undefined);
  useEffect(() => {
    onKey.current = (n) => {
      if (n < options.length) pick(options[n]);
      else if (other && n === options.length) setTyping(true);
    };
  });
  useEffect(() => {
    if (!listening) return;
    const down = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || (e.target as HTMLElement).closest("input, textarea, select, [contenteditable]")) return;
      const n = Number(e.key);
      if (n < 1 || n > 9 || Number.isNaN(n)) return;
      e.preventDefault();
      onKey.current?.(n - 1);
    };
    document.addEventListener("keydown", down);
    return () => document.removeEventListener("keydown", down);
  }, [listening]);

  const row = "transition-ui grid w-full grid-cols-[1.25rem_minmax(0,1fr)] items-center gap-3 rounded-control px-3 text-left";

  return (
    <AnswerCard
      className={className}
      label={question}
      done={answer !== null}
      summary={answer?.label ?? ""}
      onChange={
        locked
          ? undefined
          : () => {
              setLit(null);
              setTyping(false);
              setAnswer(null);
            }
      }
    >
      <AnswerHead ready={ready} action="thinking" doing="Writing a question">
        {question}
      </AnswerHead>

      <div className="flex flex-col gap-0.5">
        {options.map((o, i) => {
          const on = lit === o.id;
          return (
            <motion.button
              key={o.id}
              type="button"
              disabled={!ready}
              aria-pressed={on}
              onClick={() => pick(o)}
              whileTap={!ready ? undefined : m.press}
              transition={m.spring("micro")}
              className={cn(row, "min-h-13 py-2", on ? "bg-btn-solid text-btn-solid-fg" : "text-fg enabled:hover:bg-fill", lit && !on && "opacity-40")}
            >
              <Key on={on} n={i + 1} />
              <AnswerSlot ready={ready} index={i + 1} bar={`${[52, 38, 60, 45][i % 4]}%`}>
                <span className="block truncate font-medium leading-snug" title={o.label}>
                  {o.label}
                </span>
                {o.hint && <span className={cn("mt-0.5 block truncate text-sm", on ? "opacity-70" : "text-fg-tertiary")}>{o.hint}</span>}
              </AnswerSlot>
            </motion.button>
          );
        })}

        {other &&
          (typing ? (
            <form
              className={cn(row, "min-h-11 grid-cols-[1.25rem_minmax(0,1fr)_auto] bg-fill pr-1.5 focus-within:bg-fill-strong")}
              onSubmit={(e) => {
                e.preventDefault();
                if (text.trim()) setAnswer({ id: "other", label: text.trim() });
              }}
            >
              <Key n={options.length + 1} />
              <input
                autoFocus
                value={text}
                onChange={(e) => setText(e.target.value)}
                onKeyDown={(e) => e.key === "Escape" && setTyping(false)}
                aria-label="Your own answer"
                placeholder="Type your answer"
                className="min-w-0 bg-transparent text-fg outline-none placeholder:text-fg-tertiary"
              />
              <button type="submit" aria-label="Send answer" disabled={!text.trim()} className="transition-ui grid size-8 place-items-center rounded-full bg-btn-solid text-btn-solid-fg disabled:pointer-events-none disabled:opacity-(--disabled-opacity)">
                <AnswerIcon d={icons.arrowUp} className="size-icon-sm" />
              </button>
            </form>
          ) : (
            <button type="button" disabled={!ready} onClick={() => setTyping(true)} className={cn(row, "min-h-11 text-fg-tertiary enabled:hover:bg-fill enabled:hover:text-fg", lit && "opacity-40")}>
              <Key n={options.length + 1} />
              <AnswerSlot ready={ready} index={options.length + 1} bar="30%">
                Something else
              </AnswerSlot>
            </button>
          ))}
      </div>
    </AnswerCard>
  );
}

function Key({ n, on = false }: { n: number; on?: boolean }) {
  return <span className="grid size-5 place-items-center text-sm tabular-nums">{on ? <AnswerCheck draw /> : <span className="text-fg-tertiary">{n}</span>}</span>;
}
