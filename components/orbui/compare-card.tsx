"use client";

import { useState } from "react";
import { AnimatedNumber } from "@/components/orbui/animated-number";
import { AnswerButton, AnswerCard, AnswerFoot, AnswerHead, AnswerSlot, AnswerSwap, money, useAnswer, type AnswerProps } from "@/components/orbui/answer-card";
import { cn } from "@/lib/utils";

export type CompareItem = { id: string; name: string; note?: string; /** A photo above the name, 4:3. Give one to every item or to none. */ image?: string; /** Rolls in the last row as the choice moves. */ total?: number };
export type CompareRow = {
  id: string;
  label: string;
  /** One per item, in order. `null` when the agent couldn't find it. */
  values: (string | null)[];
  /** Index of the item that wins this row. */
  best: number;
  /** Said under the name when this row decides it, e.g. “It costs the least”. */
  why: string;
};

/** The answer is the chosen item's id. */
export type CompareCardProps = AnswerProps<string> & {
  items: CompareItem[];
  rows: CompareRow[];
  /** The row that decides the first recommendation. Defaults to the first one. */
  matters?: string;
  currency?: string;
  totalNote?: string;
};

/**
 * Options side by side, with the agent's choice lit. Press a row to say what matters most and the light moves
 * to whichever option wins it; press a column to overrule it.
 */
export function CompareCard({ status = "ready", items, rows, matters: first = rows[0]?.id, currency, totalNote, answer: given, onAnswer, locked, className }: CompareCardProps) {
  const [answer, setAnswer] = useAnswer(given, onAnswer);
  const ready = status === "ready";
  const [matters, setMatters] = useState<string | null>(first);
  const [lit, setLit] = useState(() => Math.max(0, rows.find((r) => r.id === first)?.best ?? 0));
  // An answer that came from outside wins over what was last lit
  const at = answer === null ? lit : Math.max(0, items.findIndex((it) => it.id === answer));
  const item = items[at];
  const reason = rows.find((r) => r.id === matters)?.why ?? "Your choice";
  const photos = items.some((it) => it.image);
  const cols = { gridTemplateColumns: `var(--label) repeat(${items.length}, minmax(0, 1fr))` };
  const overrule = (i: number) => {
    if (!ready) return;
    setLit(i);
    setMatters(null);
  };

  return (
    <AnswerCard className={className} label="Compare options" done={answer !== null} summary={item.name} detail={item.note} onChange={locked ? undefined : () => setAnswer(null)}>
      {/* On a narrow card each label sits above its values, so nothing is cut off */}
      <div className="[--label:0px] @md:[--label:8rem]">
        <AnswerHead ready={ready} action="searching" doing="Comparing" note={<AnswerSwap>{reason}</AnswerSwap>}>
          <AnswerSwap>{item.name}</AnswerSwap>
        </AnswerHead>

        <div className="relative">
          {/* The light: every column has its own, and only the chosen one is lit */}
          <div aria-hidden className="pointer-events-none absolute inset-y-0 left-[var(--label)] right-0 flex">
            {items.map((it, i) => (
              <span key={it.id} data-on={ready && i === at} className="chosen-fill flex-1 rounded-control before:bg-chip-selected" />
            ))}
          </div>

          <div className="relative grid items-stretch" style={cols}>
            {items.map((it, i) => (
              <button key={it.id} style={{ gridColumn: i + 2 }} type="button" disabled={!ready} aria-pressed={i === at} title={it.name} onClick={() => overrule(i)} className={cn("press-row transition-ui flex min-w-0 flex-col justify-start rounded-control pb-2 text-left", photos ? "gap-2.5 p-1.5" : "px-3 pt-3")}>
                {photos && (
                  <span className="block aspect-[4/3] w-full overflow-hidden rounded-item bg-well">
                    {/* The name is right under it, so the photo itself is not read out */}
                    {/* eslint-disable-next-line @next/next/no-img-element -- plain img, so the card works in any React app */}
                    {it.image && <img src={it.image} alt="" draggable={false} onError={(e) => (e.currentTarget.style.visibility = "hidden")} className={cn("transition-ui size-full object-cover", !ready && "opacity-0")} />}
                  </span>
                )}
                <AnswerSlot ready={ready} index={i + 1} bar="70%" className={photos ? "px-1.5" : undefined}>
                  <span className={cn("transition-ui line-clamp-2 text-sm font-medium leading-snug [overflow-wrap:anywhere]", i === at ? "text-fg" : "text-fg-tertiary")}>{it.name}</span>
                </AnswerSlot>
              </button>
            ))}
          </div>

          {rows.map((r, n) => {
            const on = r.id === matters;
            return (
              <div key={r.id} className="relative grid items-center" style={cols}>
                <button
                  type="button"
                  disabled={!ready}
                  aria-pressed={on}
                  aria-label={`${r.label} matters most`}
                  onClick={() => {
                    setMatters(r.id);
                    setLit(r.best);
                  }}
                  className={cn(
                    "press transition-ui col-span-full mr-auto flex h-8 min-w-0 max-w-full items-center rounded-control px-3 text-left text-xs @md:col-span-1 @md:mr-1 @md:h-10 @md:text-sm",
                    on ? "font-medium text-fg" : "text-fg-tertiary enabled:hover:bg-fill enabled:hover:text-fg",
                  )}
                >
                  <span className="truncate">{r.label}</span>
                </button>
                {items.map((it, i) => (
                  <span
                    key={it.id}
                    style={{ gridColumn: i + 2 }}
                    onClick={() => overrule(i)}
                    className={cn("transition-ui flex h-7 min-w-0 cursor-default items-center px-3 pb-1 text-sm tabular-nums @md:h-10 @md:pb-0", i === at ? "text-fg" : "text-fg-tertiary")}
                  >
                    <AnswerSlot ready={ready} index={n + i * 0.5 + 2} bar={`${[56, 44, 64, 50, 38][(n + i) % 5]}%`} className="w-full">
                      <span className="block truncate" title={r.values[i] ?? "Not found"}>
                        {r.values[i] ?? "Not found"}
                      </span>
                    </AnswerSlot>
                  </span>
                ))}
              </div>
            );
          })}
        </div>

        <AnswerFoot
          ready={ready}
          index={7}
          note={
            item.total !== undefined && (
              <span className="flex items-end gap-1.5 leading-none text-fg">
                <AnimatedNumber value={item.total} format={(v) => money(v, currency)} />
                <span className="truncate text-fg-tertiary">{totalNote}</span>
              </span>
            )
          }
        >
          <AnswerButton primary disabled={!ready} onClick={() => setAnswer(item.id)}>
            Choose this one
          </AnswerButton>
        </AnswerFoot>
      </div>
    </AnswerCard>
  );
}
