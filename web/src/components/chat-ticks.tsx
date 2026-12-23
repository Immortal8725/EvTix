"use client";

import { tickLabel, tickStateFor, type TickState } from "@/lib/chat-ticks";

/**
 * Crisp inline SVG single tick (sent) or double tick (delivered / read).
 * Muted ticks use the Azantix muted tone; read ticks use --tick-read, set per palette in globals.css
 * (crisp gold in dark mode, rich amber-gold in light mode) to fit the Azantix identity.
 */
export function ChatTicks({ state, className = "" }: { state: TickState; className?: string }) {
  const single = state === "SENT";
  const label = tickLabel(state);
  const colour = state === "READ" ? "text-[var(--tick-read)]" : "text-muted";
  return (
    <span role="img" aria-label={label} title={label} className={"inline-flex shrink-0 items-center " + colour + " " + className}>
      <svg
        aria-hidden="true"
        viewBox={single ? "0 0 13 12" : "0 0 19 12"}
        width={single ? 13 : 19}
        height={12}
        fill="none"
        stroke="currentColor"
        strokeWidth={1.8}
        strokeLinecap="round"
        strokeLinejoin="round"
        shapeRendering="geometricPrecision"
      >
        <path d="M1.2 6.6 4.6 10 11.6 2.2" />
        {!single && <path d="M7.4 9.9 8.1 10.6 15.1 2.2" />}
      </svg>
    </span>
  );
}

/** Ticks for an outgoing message; renders nothing for incoming messages. */
export function OutgoingTicks({ message, className }: { message: { isMine: boolean; pending?: boolean; tickState?: TickState | null; readAt?: string | null }; className?: string }) {
  if (!message.isMine) return null;
  return <ChatTicks state={tickStateFor(message)} className={className} />;
}
