"use client";

import { AnimatePresence, motion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { AnswerButton, AnswerCard, AnswerHead, count, listNames, useAnswer, type AnswerProps } from "@/components/orbui/answer-card";
import { StreamingText, useSimulatedStream } from "@/components/orbui/streaming-text";
import { useMotion } from "@/lib/motion";
import { cn } from "@/lib/utils";

export type EmailVersion = { id: string; label: string; body: string };

/** The answer is the text that was sent. */
export type EmailCardProps = Omit<AnswerProps<string>, "locked"> & {
  to: string[];
  subject: string;
  /** The draft first, then any rewrites the agent offers. */
  versions: EmailVersion[];
  /** Seconds in which sending can be undone. 0 sends at once. */
  undo?: number;
  /** Said once it's answered. Defaults to “Sent to 2 people”: change it if your app does something else, such as saving a draft. */
  sent?: string;
};

const BODY = "col-start-1 row-start-1 w-full whitespace-pre-wrap text-base leading-relaxed text-fg-secondary [overflow-wrap:anywhere]";

/** An email the agent wrote for you. Type straight into it, or have it rewritten; sending can be undone for a few seconds. */
export function EmailCard({ status = "ready", to, subject, versions, undo = 4, sent, answer: given, onAnswer, className }: EmailCardProps) {
  const m = useMotion();
  const [answer, setAnswer] = useAnswer(given, onAnswer);
  const ready = status === "ready";
  const [version, setVersion] = useState(versions[0].id);
  const [written, setWritten] = useState(false);
  const [body, setBody] = useState("");
  const [sending, setSending] = useState(false);
  const draft = versions.find((v) => v.id === version)!.body;

  const send = useRef<() => void>(undefined);
  useEffect(() => {
    send.current = () => setAnswer(body);
  });
  useEffect(() => {
    if (!sending) return;
    const id = setTimeout(() => {
      setSending(false);
      send.current?.();
    }, undo * 1000);
    return () => clearTimeout(id);
  }, [sending, undo]);

  return (
    <AnswerCard className={className} label={`Email: ${subject}`} done={answer !== null} summary={sent ?? `Sent to ${count(to.length, "person", "people")}`} detail={subject}>
      <AnswerHead
        ready={ready}
        action="working"
        doing="Writing the email"
        className="pb-0"
        note={
          <span className="block truncate" title={to.join(", ")}>
            To {listNames(to)}
          </span>
        }
      >
        {subject}
      </AnswerHead>

      {/* The whole letter holds its place from the start, so the card never grows while it's being written */}
      <div className={cn("transition-ui grid px-3 py-5", sending && "opacity-40")}>
        <span aria-hidden className={cn(BODY, "invisible")}>
          {written ? `${body} ` : draft}
        </span>
        {!ready ? (
          <span aria-hidden className="col-start-1 row-start-1 flex flex-col gap-3.5 pt-2">
            {[30, 92, 84, 60].map((w) => (
              <span key={w} className="h-2 rounded-full bg-skeleton" style={{ width: `${w}%` }} />
            ))}
          </span>
        ) : written ? (
          <textarea value={body} onChange={(e) => setBody(e.target.value)} readOnly={sending} aria-label="Email text" spellCheck={false} className={cn(BODY, "block h-full resize-none overflow-hidden bg-transparent outline-none")} />
        ) : (
          <Writing
            key={version}
            text={draft}
            onDone={() => {
              setBody(draft);
              setWritten(true);
            }}
          />
        )}
      </div>

      <div className="flex items-center justify-between gap-3 px-1 pb-1">
        <div className={cn("transition-ui flex min-w-0 gap-1 overflow-x-auto [scrollbar-width:none]", (!ready || sending) && "pointer-events-none opacity-40")}>
          {versions.map((v) => (
            <AnswerButton
              key={v.id}
              quiet
              disabled={!ready || sending}
              pressed={v.id === version}
              onClick={() => {
                if (v.id === version) return;
                setVersion(v.id);
                setWritten(false);
              }}
              className="disabled:opacity-100"
            >
              {v.label}
            </AnswerButton>
          ))}
        </div>
        <motion.button
          type="button"
          disabled={!ready || !written || (!sending && !body.trim())}
          onClick={() => setSending((s) => !s)}
          whileTap={(!ready || !written || (!sending && !body.trim())) ? undefined : m.press}
          transition={m.spring("micro")}
          className={cn("transition-ui relative h-9 w-20 shrink-0 overflow-hidden rounded-button text-sm font-medium disabled:pointer-events-none disabled:opacity-(--disabled-opacity)", sending ? "bg-chip text-fg" : "btn-primary")}
        >
          {sending && <motion.span aria-hidden className="absolute inset-0 origin-left bg-fill-strong" initial={{ scaleX: 1 }} animate={{ scaleX: 0 }} transition={{ duration: undo, ease: "linear" }} />}
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.span key={sending ? "undo" : "send"} className="relative block" {...m.swap()}>
              {sending ? "Undo" : "Send"}
            </motion.span>
          </AnimatePresence>
        </motion.button>
      </div>
    </AnswerCard>
  );
}

function Writing({ text, onDone }: { text: string; onDone: () => void }) {
  const stream = useSimulatedStream(text, { interval: 26 });
  useEffect(() => {
    if (!stream.done) return;
    // Let the last word finish fading in before the text becomes editable
    const id = setTimeout(onDone, 260);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stream.done]);
  return <StreamingText text={stream.text} className={BODY} />;
}
