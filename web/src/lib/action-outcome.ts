// What a gate action button says once the server answers. Shared by /scanner and /door.

export type Outcome = { tone: "ok" | "warn" | "bad"; label: string };
export type OutcomeInput = {
  offline?: boolean;
  tone?: "ok" | "warn" | "bad";
  valid?: boolean;
  severity?: string;
  firstName?: string;
  ticketType?: string;
  message?: string;
} | null | undefined;

export const OUTCOME_HOLD_MS = 3000;

function toneOf(r: NonNullable<OutcomeInput>): "ok" | "warn" | "bad" {
  if (r.tone) return r.tone;
  const s = String(r.severity || "").toLowerCase();
  if (s === "green" || s === "ok" || s === "valid") return "ok";
  if (s === "yellow" || s === "amber" || s === "warn") return "warn";
  if (s === "red" || s === "error" || s === "invalid") return "bad";
  return r.valid ? "ok" : "bad";
}

/** Green "Let in ✓ name · type", red "✗ Wrong code" / "✗ Already in", amber "Saved offline, will sync". */
export function buttonOutcome(r: OutcomeInput): Outcome {
  if (!r) return { tone: "bad", label: "✗ Something went wrong" };
  if (r.offline) return { tone: "warn", label: "Saved offline, will sync" };
  const tn = toneOf(r);
  const who = [r.firstName, r.ticketType].filter(Boolean).join(" · ");
  if (tn === "ok") return { tone: "ok", label: `Let in ✓${who ? " " + who : ""}` };
  const msg = String(r.message || "");
  let label: string;
  if (/already|used|scanned|duplicate/i.test(msg)) label = "Already in";
  else if (/code|signature/i.test(msg) && /wrong|invalid|incorrect|not found|unknown|match|failed/i.test(msg)) label = "Wrong code";
  else if (/locked|too many/i.test(msg)) label = "Locked, try later";
  else if (/no signal|network|offline|failed to fetch/i.test(msg)) label = "No signal";
  else label = msg && msg.length <= 28 ? msg : tn === "warn" ? "Check with supervisor" : "Not let in";
  return { tone: tn, label: `${tn === "warn" ? "⚠" : "✗"} ${label}` };
}

/** Phone vibration: one short buzz for let in, two for refused, one long for amber. */
export function vibrationPattern(tone: Outcome["tone"]): number[] {
  if (tone === "ok") return [60];
  if (tone === "warn") return [250];
  return [90, 90, 90];
}
