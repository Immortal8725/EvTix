export type TickState = "SENT" | "DELIVERED" | "READ";

/**
 * WhatsApp-style chat ticks for an outgoing message.
 * - SENT: one muted tick, the optimistic message shown before the server confirms it.
 * - DELIVERED: two muted ticks, saved on the server but not yet read.
 * - READ: two Azantix gold ticks, seen by the recipient (or every other squad member).
 */
export function tickStateFor(message: { pending?: boolean; tickState?: TickState | null; readAt?: string | null }): TickState {
  if (message.pending) return "SENT";
  if (message.tickState === "READ" || message.tickState === "DELIVERED" || message.tickState === "SENT") return message.tickState;
  return message.readAt ? "READ" : "DELIVERED";
}

export function tickLabel(state: TickState): string {
  if (state === "READ") return "Read";
  if (state === "DELIVERED") return "Delivered";
  return "Sending";
}
