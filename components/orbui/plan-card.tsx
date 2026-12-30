"use client";

import { AnimatePresence, motion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { AnimatedNumber } from "@/components/orbui/animated-number";
import { AnswerButton, AnswerCard, AnswerFoot, AnswerHead, AnswerIcon, AnswerSlot, AnswerSwap, count, litTone, useAnswer, type AnswerProps } from "@/components/orbui/answer-card";
import { useMotion } from "@/lib/motion";
import { cn } from "@/lib/utils";
import { icons } from "@/lib/icons";

export type PlanIdea = { title: string; note?: string; minutes: number };
/** `others`: the agent's other ideas for this part of the day, for Swap. */
export type PlanStop = PlanIdea & { id: string; others?: PlanIdea[] };
/** `start` is minutes from midnight: 10:30 is 630. */
export type PlanDay = { id: string; label: string; /** Said in full, e.g. “Saturday 16 January”. */ full: string; start: number; stops: PlanStop[] };
/** What's left in the plan, in order, with the times it came to. */
export type PlanAnswer = { day: string; id: string; title: string; start: number; minutes: number }[];

export type PlanCardProps = AnswerProps<PlanAnswer> & {
  title: string;
  days: PlanDay[];
  /** Minutes between one stop and the next. */
  gap?: number;
  note?: string;
  /** The button. */
  submit?: string;
};

const SWAP = "M8 3 4 7l4 4M4 7h16M16 21l4-4-4-4M20 17H4";
const REMOVED = -1;

const clock = (min: number) => `${Math.floor(min / 60) % 24}:${String(Math.round(min) % 60).padStart(2, "0")}`;
const lasts = (min: number) => [min >= 60 && `${Math.floor(min / 60)} h`, min % 60 > 0 && `${min % 60} min`].filter(Boolean).join(" ");
const keyOf = (day: PlanDay, stop: PlanStop) => `${day.id}/${stop.id}`;
const ideasOf = (stop: PlanStop): PlanIdea[] => [stop, ...(stop.others ?? [])];

/** The day as it stands: each stop starts when the one before it lets it. */
function timesOf(day: PlanDay, picks: Record<string, number>, gap: number) {
  let at = day.start;
  return day.stops.flatMap((stop) => {
    const pick = picks[keyOf(day, stop)] ?? 0;
    if (pick === REMOVED) return [];
    const idea = ideasOf(stop)[pick] ?? stop;
    const row = { stop, idea, start: at };
    at += idea.minutes + gap;
    return [row];
  });
}

/** A plan your agent made, day by day. Swap a stop for its other idea or drop it, and the times after it move. */
export function PlanCard({ status = "ready", title, days, gap = 15, note, submit = "Use this plan", answer: given, onAnswer, locked, className }: PlanCardProps) {
  const m = useMotion();
  const [answer, setAnswer] = useAnswer(given, onAnswer);
  const ready = status === "ready";
  const [shown, setShown] = useState(days[0]?.id);
  /** Which idea each stop is on. Kept through folding, so Change opens it as it was. */
  const [picks, setPicks] = useState<Record<string, number>>({});
  const day = days.find((d) => d.id === shown) ?? days[0];

  const plan = days.map((d) => ({ day: d, rows: timesOf(d, picks, gap) }));
  const total = plan.reduce((n, p) => n + p.rows.length, 0);
  const rows = plan.find((p) => p.day === day)?.rows ?? [];
  const end = rows.length ? rows[rows.length - 1].start + rows[rows.length - 1].idea.minutes : 0;
  const removed = day ? day.stops.length - rows.length : 0;

  // The pressed button leaves with its row: hand the keyboard to the way back
  const back = useRef<HTMLSpanElement>(null);
  const before = useRef(removed);
  useEffect(() => {
    if (removed > before.current) back.current?.querySelector("button")?.focus({ preventScroll: true });
    before.current = removed;
  }, [removed]);

  const set = (stop: PlanStop, pick: number) => setPicks((now) => ({ ...now, [keyOf(day, stop)]: pick }));
  const putBack = () => setPicks((now) => ({ ...now, ...Object.fromEntries(day.stops.filter((s) => now[keyOf(day, s)] === REMOVED).map((s) => [keyOf(day, s), 0])) }));
  const settled = answer ? { days: new Set(answer.map((a) => a.day)).size, stops: answer.length } : { days: 0, stops: 0 };

  return (
    <AnswerCard
      className={className}
      label={title}
      done={answer !== null}
      summary={title}
      detail={settled.days > 1 ? `${count(settled.days, "day")}, ${count(settled.stops, "stop")}` : count(settled.stops, "stop")}
      onChange={locked ? undefined : () => setAnswer(null)}
    >
      <AnswerHead
        ready={ready}
        action="planning"
        doing="Making a plan"
        note={day && <AnswerSwap>{rows.length ? `${day.full}, ${clock(rows[0].start)} to ${clock(end)}` : `${day.full}, nothing planned`}</AnswerSwap>}
      >
        {title}
      </AnswerHead>

      {days.length > 1 && (
        <div role="radiogroup" aria-label="Day" className="mb-2 grid gap-1" style={{ gridTemplateColumns: `repeat(${days.length}, minmax(0, 1fr))` }}>
          {days.map((d, i) => {
            const on = d === day;
            return (
              <button
                key={d.id}
                type="button"
                role="radio"
                aria-checked={on}
                aria-label={d.full}
                disabled={!ready}
                onClick={() => setShown(d.id)}
                className={cn("press transition-ui h-9 min-w-0 rounded-control px-2 text-center text-sm chosen-fill", ready && "before:bg-chip-selected", on && ready ? "text-fg" : "text-fg-tertiary enabled:hover:bg-fill enabled:hover:text-fg")}
              >
                <AnswerSlot ready={ready} index={i + 1} bar="50%" className="justify-items-center [&>span:last-child]:w-full">
                  <span className="block truncate" title={d.label}>{d.label}</span>
                </AnswerSlot>
              </button>
            );
          })}
        </div>
      )}

      {day && <Strip key={day.id} rows={rows} from={day.start} to={longest(day, gap)} ready={ready} />}

      {/* Every day takes the same room, so the button under them stays where it is */}
      <div className="mt-2 grid *:[grid-area:1/1]">
        {plan.map(({ day: d, rows: list }) => {
          const on = d === day;
          return (
            <motion.ul key={d.id} inert={!on} aria-label={d.full} className={cn("min-w-0", !on && "invisible")} initial={false} animate={{ opacity: on ? 1 : 0 }} transition={on ? m.tween("base") : { duration: 0 }}>
              <AnimatePresence initial={false}>
                {list.map(({ stop, idea, start }, i) => {
                  const ideas = ideasOf(stop);
                  const pick = Math.max(0, ideas.indexOf(idea));
                  return (
                    <motion.li key={stop.id} className="overflow-hidden" {...m.collapse()}>
                      <div className="grid min-h-13 grid-cols-[3rem_minmax(0,1fr)_auto] items-center gap-2 py-1.5 pl-3 pr-1">
                        <AnswerSlot ready={ready} index={i + 2} bar="70%" className="text-sm text-fg-tertiary">
                          <AnimatedNumber value={start} format={clock} />
                        </AnswerSlot>
                        <AnswerSlot ready={ready} index={i + 2} bar={`${[58, 42, 66, 50][i % 4]}%`}>
                          <span className="block font-medium leading-snug text-fg [overflow-wrap:anywhere]">
                            <AnswerSwap>{idea.title}</AnswerSwap>
                          </span>
                          <span className="mt-0.5 block text-sm text-fg-tertiary [overflow-wrap:anywhere]">
                            <AnswerSwap>{[lasts(idea.minutes), idea.note].filter(Boolean).join(", ")}</AnswerSwap>
                          </span>
                        </AnswerSlot>
                        <span className={cn("transition-ui flex", !ready && "opacity-0")}>
                          {ideas.length > 1 && <RowButton label={`Swap ${idea.title}`} d={SWAP} disabled={!ready} onClick={() => set(stop, (pick + 1) % ideas.length)} />}
                          <RowButton label={`Remove ${idea.title}`} d={icons.x} disabled={!ready} onClick={() => set(stop, REMOVED)} />
                        </span>
                      </div>
                    </motion.li>
                  );
                })}
              </AnimatePresence>
            </motion.ul>
          );
        })}
      </div>

      <AnswerFoot
        ready={ready}
        note={
          removed > 0 ? (
            <span ref={back} className="-ml-3.5 block">
              <AnswerButton quiet onClick={putBack}>
                Put back {removed}
              </AnswerButton>
            </span>
          ) : (
            <span className="block truncate text-sm" title={note}>
              {note}
            </span>
          )
        }
      >
        <AnswerButton
          primary
          disabled={!ready || total === 0}
          onClick={() => setAnswer(plan.flatMap((p) => p.rows.map(({ stop, idea, start }) => ({ day: p.day.id, id: stop.id, title: idea.title, start, minutes: idea.minutes }))))}
        >
          {submit}
        </AnswerButton>
      </AnswerFoot>
    </AnswerCard>
  );
}

/** The most room a day could take, so its strip keeps one scale while stops come and go. */
function longest(day: PlanDay, gap: number) {
  return day.stops.reduce((at, stop) => at + Math.max(...ideasOf(stop).map((i) => i.minutes)) + gap, day.start) - (day.stops.length ? gap : 0);
}

/** The day as one band of light: a block for each stop, as long as it lasts. The list says the same in words. */
function Strip({ rows, from, to, ready }: { rows: ReturnType<typeof timesOf>; from: number; to: number; ready: boolean }) {
  const m = useMotion();
  const span = Math.max(1, to - from);
  const shape = rows.map((r) => `${r.stop.id}${r.start}${r.idea.minutes}`).join();
  return (
    <div aria-hidden className="relative h-10 overflow-hidden rounded-control bg-well">
      <AnimatePresence initial={false}>
        {rows.map(({ stop, idea, start }, i) => (
          <motion.span
            key={stop.id}
            layout={!m.reduce}
            layoutDependency={shape}
            className="absolute inset-y-1 rounded-item"
            style={{ left: `calc(${((start - from) / span) * 100}% + 4px)`, width: `max(2px, calc(${(idea.minutes / span) * 100}% - 8px))`, background: litTone(100 - (i / Math.max(1, rows.length - 1)) * 70) }}
            initial={{ opacity: 0 }}
            animate={{ opacity: ready ? 1 : 0 }}
            exit={{ opacity: 0, transition: m.tween("fast") }}
            transition={{ ...m.tween("base"), layout: m.spring("layout") }}
          />
        ))}
      </AnimatePresence>
    </div>
  );
}

function RowButton({ label, d, disabled, onClick }: { label: string; d: string; disabled: boolean; onClick: () => void }) {
  const m = useMotion();
  return (
    <motion.button
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
      whileTap={m.press}
      transition={m.spring("micro")}
      className="transition-ui grid size-9 shrink-0 place-items-center rounded-full text-fg-tertiary enabled:hover:bg-fill enabled:hover:text-fg"
    >
      <AnswerIcon d={d} className="size-icon-sm" />
    </motion.button>
  );
}
