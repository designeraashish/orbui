"use client";

import { AnimatePresence, motion } from "motion/react";
import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { AgentStateOrb, type AgentAction } from "@/components/orbui/agent-state-orb";
import { TextShimmer } from "@/components/orbui/text-shimmer";
import { useMotion } from "@/lib/motion";
import { cn } from "@/lib/utils";
import { icons } from "@/lib/icons";

/* The base every answer card is built on: the surface that folds, the headline that says what the agent is
   doing, bars that turn into values, and the few controls the cards share. Use it to make your own. */

/** loading: the agent is still filling it in. ready: waiting on the person. */
export type AnswerStatus = "loading" | "ready";

/** What every answer card takes. `T` is the shape of its answer. */
export type AnswerProps<T> = {
  status?: AnswerStatus;
  /** The answer, when you keep it yourself. `null` is unanswered. Leave it out and the card keeps it. */
  answer?: T | null;
  /** Called with the answer, and with `null` when the person presses Change. */
  onAnswer?: (answer: T | null) => void;
  /** Settled for good: hides Change. */
  locked?: boolean;
  className?: string;
};

/** Keeps the answer, unless the parent does. */
export function useAnswer<T>(answer: T | null | undefined, onAnswer?: (answer: T | null) => void) {
  const [inner, setInner] = useState<T | null>(null);
  const set = (next: T | null) => {
    if (answer === undefined) setInner(next);
    onAnswer?.(next);
  };
  return [answer === undefined ? inner : answer, set] as const;
}

export type AnswerCardProps = {
  /** What a screen reader calls the card. */
  label: string;
  /** Answered: the card folds into one line. */
  done: boolean;
  /** The answer in a few words, shown on that line. */
  summary: string;
  detail?: string;
  /** Opens the card again. Leave it out when the answer can't be taken back, such as a sent email. */
  onChange?: () => void;
  /** The light at the card's foot, once the answer is ready. Every card has it; `false` turns it off. */
  lit?: boolean;
  className?: string;
  children: ReactNode;
};

/** The surface. Once answered it folds into one line that says what was chosen, so a long chat stays short. */
export function AnswerCard({ label, done, summary, detail, onChange, lit, className, children }: AnswerCardProps) {
  const m = useMotion();
  const line = useRef<HTMLDivElement>(null);
  const wasDone = useRef(done);

  // The first face is simply there; only a change of face folds. Not AnimatePresence's initial={false}: that
  // would also switch off every entrance inside the card
  const [first] = useState(done);
  const [turned, setTurned] = useState(false);
  if (!turned && done !== first) setTurned(true);
  const fold = { ...m.collapse(), ...(!turned && { initial: false as const }) };

  useEffect(() => {
    // The pressed button is leaving: hand its focus to the line that replaces it
    if (done && !wasDone.current && line.current?.parentElement?.parentElement?.contains(document.activeElement)) line.current.focus({ preventScroll: true });
    wasDone.current = done;
  }, [done]);

  return (
    <div role="group" aria-label={label} data-folded={done || undefined} data-glow={lit === false ? "off" : undefined} className={cn("card-lit @container w-full overflow-hidden rounded-card bg-card text-base", className)}>
      <AnimatePresence>
        {done ? (
          <motion.div key="line" className="overflow-hidden" {...fold}>
            <div ref={line} tabIndex={-1} className="flex min-h-13 items-center gap-3 py-2 pl-4 pr-2 outline-none">
              <AnswerCheck className="text-fg" draw />
              <p className="min-w-0 flex-1 truncate" title={detail ? `${summary}, ${detail}` : summary}>
                <span className="font-medium text-fg">{summary}</span>
                {detail && <span className="ml-2.5 text-fg-tertiary">{detail}</span>}
              </p>
              {onChange && (
                <AnswerButton quiet onClick={onChange}>
                  Change
                </AnswerButton>
              )}
            </div>
          </motion.div>
        ) : (
          <motion.div key="open" className="overflow-hidden" {...fold}>
            <div className="p-2">{children}</div>
          </motion.div>
        )}
      </AnimatePresence>
      {/* Persistent live region: freshly mounted ones are often not announced */}
      <span className="sr-only" role="status">
        {done ? `${summary}. ${detail ?? ""}` : ""}
      </span>
    </div>
  );
}

/** The card's one large line. While loading it says what the agent is doing instead. */
export function AnswerHead({
  ready,
  action = "thinking",
  doing,
  note,
  big = false,
  className,
  children,
}: {
  ready: boolean;
  action?: AgentAction;
  /** Said while loading, e.g. “Reading your calendar”. */
  doing: string;
  note?: ReactNode;
  /** The answer is one number on its own: a price, a time, a saving. */
  big?: boolean;
  className?: string;
  children: ReactNode;
}) {
  const m = useMotion();
  return (
    <div data-answer-ready={ready || undefined} className={cn("px-3 pb-4 pt-3", className)}>
      <div className={cn("grid grid-cols-[minmax(0,1fr)] items-center *:[grid-area:1/1]", big ? "min-h-[3.125rem]" : "min-h-7")}>
        <AnimatePresence initial={false}>
          {ready ? (
            <motion.div key="title" {...m.fadeUp(m.distance.sm)} className={cn("min-w-0 text-balance font-light tracking-tight text-fg [overflow-wrap:anywhere]", big ? "text-6xl" : "text-2xl")}>
              {children}
            </motion.div>
          ) : (
            <motion.div key="doing" {...m.fadeUp(m.distance.sm)} className="flex h-7 items-center gap-2.5">
              <AgentStateOrb action={action} size={24} />
              <TextShimmer>{doing}</TextShimmer>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
      {note != null && (
        <AnswerSlot ready={ready} bar="45%" className="mt-1 text-fg-tertiary">
          {note}
        </AnswerSlot>
      )}
    </div>
  );
}

/** The last row: a short note on the left, the button on the right. */
export function AnswerFoot({ ready, index = 6, note, children }: { ready: boolean; index?: number; note?: ReactNode; children: ReactNode }) {
  return (
    <div className="flex min-h-9 items-center justify-between gap-3 pb-1 pl-3 pr-1 pt-4">
      <AnswerSlot ready={ready} index={index} bar="6rem" className="flex-1 text-fg-tertiary">
        {note}
      </AnswerSlot>
      {children}
    </div>
  );
}

/** A value that waits as a bar at its real size, so nothing moves when it lands. */
export function AnswerSlot({ ready, index = 0, bar = "60%", className, children }: { ready: boolean; /** Place in the group's stagger. */ index?: number; bar?: string; className?: string; children: ReactNode }) {
  const m = useMotion();
  return (
    <span className={cn("grid min-w-0 grid-cols-[minmax(0,1fr)] *:[grid-area:1/1]", className)}>
      <motion.span
        aria-hidden
        className="h-2 self-center justify-self-[inherit] rounded-full bg-skeleton"
        style={{ width: bar }}
        initial={false}
        animate={{ opacity: ready ? 0 : 1 }}
        transition={{ ...m.tween("fast"), delay: ready ? m.stagger(index) : 0 }}
      />
      <motion.span
        aria-hidden={!ready}
        className="block min-w-0"
        initial={false}
        animate={{ opacity: ready ? 1 : 0, y: ready || m.reduce ? 0 : m.distance.sm }}
        transition={{ ...m.tween("slow"), delay: ready ? m.stagger(index) : 0 }}
      >
        {children}
      </motion.span>
    </span>
  );
}

/** Text that crossfades in place when it changes. */
export function AnswerSwap({ children }: { children: string }) {
  const m = useMotion();
  return (
    <span className="grid grid-cols-[minmax(0,1fr)] *:[grid-area:1/1]">
      <AnimatePresence initial={false}>
        <motion.span key={children} className="min-w-0" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: m.tween("fast") }} transition={m.tween("base")}>
          {children}
        </motion.span>
      </AnimatePresence>
    </span>
  );
}

export function AnswerButton({
  primary = false,
  quiet = false,
  pressed,
  label,
  disabled,
  onClick,
  className,
  children,
}: {
  primary?: boolean;
  /** No fill until hovered. */
  quiet?: boolean;
  pressed?: boolean;
  label?: string;
  disabled?: boolean;
  onClick?: () => void;
  className?: string;
  children: ReactNode;
}) {
  const m = useMotion();
  return (
    <motion.button
      type="button"
      disabled={disabled}
      aria-pressed={pressed}
      aria-label={label}
      onClick={onClick}
      whileTap={disabled ? undefined : m.press}
      transition={m.spring("micro")}
      className={cn(
        "transition-ui h-9 shrink-0 rounded-button px-3.5 text-sm disabled:pointer-events-none disabled:opacity-(--disabled-opacity)",
        pressed !== undefined && "chosen-fill before:bg-chip-selected",
        primary ? "btn-primary px-4 font-medium" : pressed ? "text-fg" : quiet ? "text-fg-tertiary hover:bg-fill hover:text-fg" : "bg-chip text-fg hover:bg-chip-hover",
        className,
      )}
    >
      {children}
    </motion.button>
  );
}

export function AnswerCheck({ className, draw = false }: { className?: string; draw?: boolean }) {
  const m = useMotion();
  return (
    <svg viewBox="0 0 24 24" className={cn("size-icon shrink-0", className)} aria-hidden>
      <motion.path
        d={icons.check}
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        initial={draw && !m.reduce ? { pathLength: 0 } : false}
        animate={{ pathLength: 1 }}
        transition={{ ...m.tween("slow"), delay: draw ? m.stagger(2) : 0 }}
      />
    </svg>
  );
}

/** A solid tone between the card and the text color, for surfaces that pass over others: fills are see-through. */
export const tone = (percent: number) => `color-mix(in oklab, var(--text-primary) ${percent}%, var(--card-bg))`;

/** A step on the lit ramp, for data with several parts: 100 stands out most, 0 least, in both themes. */
export const litTone = (percent: number) =>
  percent > 50 ? `color-mix(in oklab, var(--lit-high) ${(percent - 50) * 2}%, var(--lit-mid))` : `color-mix(in oklab, var(--lit-mid) ${percent * 2}%, var(--lit-low))`;

/** A 16px line icon from one path. */
export function AnswerIcon({ d, className }: { d: string; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={cn("size-icon shrink-0", className)} aria-hidden>
      <path d={d} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** Minus, number, plus. */
export function AnswerStepper({ value, min = 0, max = 99, label, disabled, onChange }: { value: number; min?: number; max?: number; label: string; disabled?: boolean; onChange: (value: number) => void }) {
  const step = (by: number, d: string, name: string) => (
    <button
      type="button"
      aria-label={`${name} ${label}`}
      disabled={disabled || value + by < min || value + by > max}
      onClick={() => onChange(value + by)}
      className="transition-ui grid size-8 place-items-center rounded-full text-fg-tertiary enabled:hover:bg-fill enabled:hover:text-fg disabled:pointer-events-none disabled:opacity-(--disabled-opacity)"
    >
      <AnswerIcon d={d} className="size-icon-sm" />
    </button>
  );
  return (
    <span className="flex shrink-0 items-center rounded-full bg-chip">
      {step(-1, "M5.25 12h13.5", "Fewer")}
      <span className="min-w-5 text-center text-sm tabular-nums text-fg">{value}</span>
      {step(1, icons.plus, "More")}
    </span>
  );
}

/** A flat slider. With `stops` it snaps between a few marked places. */
export function AnswerSlider({
  value,
  min,
  max,
  step = 1,
  stops = false,
  label,
  valueText,
  disabled = false,
  onChange,
}: {
  value: number;
  min: number;
  max: number;
  step?: number;
  stops?: boolean;
  label: string;
  valueText?: string;
  disabled?: boolean;
  onChange: (value: number) => void;
}) {
  const m = useMotion();
  const rail = useRef<HTMLDivElement>(null);
  const [held, setHeld] = useState(false);
  const part = ((value - min) / (max - min)) * 100;
  const move = m.reduce || (held && !stops) ? { duration: 0 } : m.spring("micro");
  const snap = (v: number) => {
    const next = Math.min(max, Math.max(min, min + Math.round((v - min) / step) * step));
    if (next !== value) onChange(next);
  };
  const follow = (e: PointerEvent) => {
    const box = rail.current?.getBoundingClientRect();
    if (box) snap(min + ((e.clientX - box.left) / box.width) * (max - min));
  };
  const onKey = (e: KeyboardEvent) => {
    const to = { ArrowRight: value + step, ArrowUp: value + step, ArrowLeft: value - step, ArrowDown: value - step, Home: min, End: max }[e.key];
    if (to === undefined || disabled) return;
    e.preventDefault();
    snap(to);
  };

  return (
    <div
      className={cn("transition-ui relative h-10 touch-none select-none px-2.5", disabled ? "pointer-events-none opacity-(--disabled-opacity)" : "cursor-pointer")}
      onPointerDown={(e) => {
        holdPointer(e);
        setHeld(true);
        follow(e);
      }}
      onPointerMove={(e) => held && follow(e)}
      onPointerUp={() => setHeld(false)}
      onPointerCancel={() => setHeld(false)}
    >
      <div ref={rail} className="relative h-full">
        <div className="absolute -inset-x-2.5 top-1/2 h-1.5 -translate-y-1/2 overflow-hidden rounded-full bg-fill-strong">
          <div className="absolute inset-x-2.5 inset-y-0">
            <motion.div className="absolute inset-y-0 -left-2.5 right-0 bg-fill-contrast" initial={false} animate={{ x: `${part - 100}%` }} transition={move} />
          </div>
        </div>
        {stops &&
          Array.from({ length: Math.round((max - min) / step) + 1 }, (_, i) => (
            <span key={i} aria-hidden className={cn("absolute top-1/2 size-1 -translate-x-1/2 -translate-y-1/2 rounded-full", min + i * step <= value ? "bg-btn-solid-fg opacity-40" : "bg-fg-muted")} style={{ left: `${((i * step) / (max - min)) * 100}%` }} />
          ))}
        <motion.div className="pointer-events-none absolute inset-0" initial={false} animate={{ x: `${part}%` }} transition={move}>
          <div
            role="slider"
            tabIndex={disabled ? -1 : 0}
            aria-label={label}
            aria-valuemin={min}
            aria-valuemax={max}
            aria-valuenow={value}
            aria-valuetext={valueText}
            onKeyDown={onKey}
            className="pointer-events-auto absolute left-0 top-1/2 size-5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-btn-solid"
          />
        </motion.div>
      </div>
    </div>
  );
}

/** Keeps a drag going when the pointer leaves the element. */
export function holdPointer(e: PointerEvent) {
  try {
    e.currentTarget.setPointerCapture(e.pointerId);
  } catch {
    // The pointer is already up: nothing to hold
  }
}

/** An amount in a currency, without needless cents: €410, €48.20. */
export function money(amount: number, currency = "EUR") {
  return new Intl.NumberFormat("en-US", { style: "currency", currency, minimumFractionDigits: Number.isInteger(amount) ? 0 : 2 }).format(amount);
}

/** “Maya, Jonas and 10 others” */
export function listNames(names: string[], show = 2) {
  if (names.length <= show + 1) return new Intl.ListFormat("en", { type: "conjunction" }).format(names);
  return `${names.slice(0, show).join(", ")} and ${names.length - show} others`;
}

/** “1 task”, “3 tasks” */
export function count(n: number, one: string, many = `${one}s`) {
  return `${n} ${new Intl.PluralRules("en").select(n) === "one" ? one : many}`;
}
