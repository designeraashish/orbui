"use client";

import { motion } from "motion/react";
import { useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { AnimatedNumber } from "@/components/orbui/animated-number";
import { AnswerButton, AnswerCard, AnswerFoot, AnswerHead, AnswerSlot, holdPointer, useAnswer, type AnswerProps } from "@/components/orbui/answer-card";
import { useMotion } from "@/lib/motion";
import { cn } from "@/lib/utils";

/** Times are minutes from midnight: 10:30 is 630. */
export type BookingDay = { id: string; weekday: string; date: number; /** Said in full, e.g. “Tuesday 12 January”. */ full: string; busy: [from: number, to: number][] };
export type BookingSlot = { day: string; start: number };

export type BookingCardProps = AnswerProps<BookingSlot> & {
  days: BookingDay[];
  /** The time the agent proposes. */
  suggested: BookingSlot;
  /** Minutes the meeting takes. */
  length?: number;
  /** Start and end of the day shown. */
  from?: number;
  to?: number;
  note?: string;
};

const STEP = 15;
const clock = (min: number) => `${Math.floor(min / 60)}:${String(min % 60).padStart(2, "0")}`;

/** Your days with the meetings already on them. Slide the block along: it only stops where you're free. */
export function BookingCard({ status = "ready", days, suggested, length = 45, from = 540, to = 1020, note, answer: given, onAnswer, locked, className }: BookingCardProps) {
  const m = useMotion();
  const [answer, setAnswer] = useAnswer(given, onAnswer);
  const ready = status === "ready";
  const track = useRef<HTMLDivElement>(null);
  const [held, setHeld] = useState(suggested);
  const slot = answer ?? held;
  const span = to - from;

  const free = useMemo(() => {
    const open = (d: BookingDay) => {
      const starts: number[] = [];
      for (let t = from; t + length <= to; t += STEP) if (!d.busy.some(([a, b]) => t < b && t + length > a)) starts.push(t);
      return starts;
    };
    return Object.fromEntries(days.map((d) => [d.id, open(d)]));
  }, [days, from, to, length]);

  const day = days.find((d) => d.id === slot.day) ?? days[0];
  const starts = free[day.id];
  const nearest = (list: number[], t: number) => list.reduce((a, b) => (Math.abs(b - t) < Math.abs(a - t) ? b : a), list[0]);

  const drag = (e: PointerEvent) => {
    const box = track.current?.getBoundingClientRect();
    if (!box || !ready || !starts.length) return;
    const start = nearest(starts, from + ((e.clientX - box.left) / box.width) * span - length / 2);
    if (start !== slot.start) setHeld({ day: day.id, start });
  };

  const onKey = (e: KeyboardEvent) => {
    const i = starts.indexOf(slot.start);
    const next = { ArrowRight: i + 1, ArrowUp: i + 1, ArrowLeft: i - 1, ArrowDown: i - 1, Home: 0, End: starts.length - 1 }[e.key];
    if (next === undefined) return;
    e.preventDefault();
    if (starts[next] !== undefined) setHeld({ day: day.id, start: starts[next] });
  };

  const at = (min: number) => `${((min - from) / span) * 100}%`;
  const hours = Array.from({ length: Math.floor(span / 60) + 1 }, (_, i) => from + i * 60);

  return (
    <AnswerCard
      className={className}
      label="Pick a time"
      done={answer !== null}
      summary={`${day.full}, ${clock(slot.start)}`}
      detail={note}
      onChange={
        locked
          ? undefined
          : () => {
              setHeld(slot);
              setAnswer(null);
            }
      }
    >
      <AnswerHead ready={ready} action="planning" doing="Reading your calendar" note={day.full} className="pb-5 [&>div:first-child]:min-h-[3.125rem]">
        <span className="flex items-end gap-2.5">
          <AnimatedNumber value={slot.start} format={clock} className="text-6xl" />
          <span className="flex items-end gap-1.5 pb-[3px] text-2xl leading-none text-fg-tertiary">
            <span className="leading-none">to</span>
            <AnimatedNumber value={slot.start + length} format={clock} />
          </span>
        </span>
      </AnswerHead>

      <div role="radiogroup" aria-label="Day" className="grid gap-1" style={{ gridTemplateColumns: `repeat(${days.length}, minmax(0, 1fr))` }}>
        {days.map((d, i) => {
          const on = d.id === day.id;
          const none = free[d.id].length === 0;
          return (
            <button
              key={d.id}
              type="button"
              role="radio"
              aria-checked={on}
              aria-label={none ? `${d.full}, no free time` : d.full}
              disabled={!ready || none}
              onClick={() => setHeld({ day: d.id, start: nearest(free[d.id], slot.start) })}
              className={cn("press transition-ui min-w-0 rounded-control py-2 text-center", on && ready ? "bg-chip-hover text-fg" : "text-fg-tertiary enabled:hover:bg-fill enabled:hover:text-fg", none && ready && "line-through opacity-40")}
            >
              <AnswerSlot ready={ready} index={i + 1} bar="50%" className="justify-items-center">
                <span className="block text-xs">{d.weekday}</span>
                <span className="block text-md font-medium tabular-nums">{d.date}</span>
              </AnswerSlot>
            </button>
          );
        })}
      </div>

      <div
        ref={track}
        className={cn("relative mt-3 h-14 touch-none select-none overflow-hidden rounded-control bg-well", ready && "cursor-grab active:cursor-grabbing")}
        onPointerDown={(e) => {
          holdPointer(e);
          drag(e);
        }}
        onPointerMove={(e) => e.buttons > 0 && drag(e)}
      >
        {day.busy.map(([a, b], i) => (
          <motion.span
            key={`${day.id}-${a}`}
            className="absolute inset-y-1 grid place-items-center overflow-hidden rounded-item bg-fill-strong text-2xs text-fg-tertiary"
            style={{ left: `calc(${at(a)} + 2px)`, width: `calc(${((b - a) / span) * 100}% - 4px)` }}
            initial={{ opacity: 0 }}
            animate={{ opacity: ready ? 1 : 0 }}
            transition={{ ...m.tween("base"), delay: ready ? m.stagger(i) : 0 }}
          >
            {b - a >= 60 && "Busy"}
          </motion.span>
        ))}
        <motion.div
          role="slider"
          tabIndex={ready ? 0 : -1}
          aria-label="Start time"
          aria-valuemin={from}
          aria-valuemax={to - length}
          aria-valuenow={slot.start}
          aria-valuetext={`${clock(slot.start)} to ${clock(slot.start + length)}`}
          onKeyDown={onKey}
          className="absolute inset-y-1 left-0 px-0.5 outline-none [&:focus-visible>span]:ring-2 [&:focus-visible>span]:ring-inset [&:focus-visible>span]:ring-line-strong"
          style={{ width: `${(length / span) * 100}%` }}
          initial={false}
          animate={{ x: `${((slot.start - from) / length) * 100}%`, opacity: ready ? 1 : 0 }}
          transition={m.reduce ? { duration: 0 } : m.spring("micro")}
        >
          <span className="flex h-full items-center justify-center gap-[3px] rounded-item bg-btn-solid text-btn-solid-fg">
            <span className="h-3.5 w-[1.5px] rounded-full bg-current opacity-40" />
            <span className="h-3.5 w-[1.5px] rounded-full bg-current opacity-40" />
          </span>
        </motion.div>
      </div>
      <div aria-hidden className="relative mt-2 h-4 text-2xs tabular-nums text-fg-tertiary">
        {hours.map((h, i) => {
          const last = i === hours.length - 1;
          return (
            <span key={h} className={cn("absolute", i === 0 ? "left-1" : last ? "right-1" : "-translate-x-1/2", i % 2 && "hidden @sm:block")} style={i && !last ? { left: at(h) } : undefined}>
              {h / 60}
            </span>
          );
        })}
      </div>

      <AnswerFoot
        ready={ready}
        note={
          <span className="block truncate text-sm" title={note}>
            {note}
          </span>
        }
      >
        <AnswerButton primary disabled={!ready} onClick={() => setAnswer(slot)}>
          Book this time
        </AnswerButton>
      </AnswerFoot>
    </AnswerCard>
  );
}
