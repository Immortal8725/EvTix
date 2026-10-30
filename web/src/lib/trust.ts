/** Reviews, organiser questions, support and API-key helpers shared by pages and tests. */

export type QuestionKind = "text" | "choice" | "yesno";
export type Question = {
  id?: string;
  label: string;
  kind: QuestionKind;
  options: string[];
  required: boolean;
  purpose: string;
  ticketTypeId?: string | null;
  answer?: string;
};

export const KIND_LABELS: Record<QuestionKind, string> = { text: "Short answer", choice: "Pick one", yesno: "Yes or no" };

/** Same words the API refuses. POPIA special personal information has no place on a ticket form. */
const SENSITIVE = /\b(id number|identity number|passport|religion|race|ethnic|medical|health|hiv|disability|bank account|card number|cvv|pin|password|sexual)\b/i;

export function questionProblems(qs: Question[]): string[] {
  const out: string[] = [];
  if (qs.length > 15) out.push("Keep it to 15 questions or fewer");
  qs.forEach((q, i) => {
    const name = q.label.trim() || `Question ${i + 1}`;
    if (!q.label.trim()) out.push(`Question ${i + 1} needs wording`);
    if (q.label.length > 200) out.push(`${name} is too long`);
    if (SENSITIVE.test(q.label)) out.push(`${name} asks for sensitive personal information. Azantix does not collect that at checkout.`);
    if (q.purpose.trim().length < 8) out.push(`${name} needs a short "why we collect this" note (POPIA)`);
    if (q.kind === "choice") {
      const opts = q.options.map((o) => o.trim()).filter(Boolean);
      if (opts.length < 2 || opts.length > 20) out.push(`${name} needs 2 to 20 choices`);
    }
  });
  return out;
}

export function answerProblems(qs: Question[], answers: Record<string, string>): string[] {
  const out: string[] = [];
  for (const q of qs) {
    const a = (answers[q.id || ""] || "").trim();
    if (q.required && !a) out.push(`Please answer: ${q.label}`);
    if (a && q.kind === "choice" && !q.options.includes(a)) out.push(`Pick one of the options for: ${q.label}`);
    if (a && q.kind === "yesno" && a !== "Yes" && a !== "No") out.push(`Answer yes or no for: ${q.label}`);
    if (a.length > 500) out.push(`Keep your answer to ${q.label} under 500 characters`);
  }
  return out;
}

export function stars(rating: number) {
  const r = Math.round(Math.min(5, Math.max(0, rating)));
  return "★".repeat(r) + "☆".repeat(5 - r);
}

export function averageLabel(average: number | null | undefined, count: number) {
  if (!count || average == null) return "No reviews yet";
  return `${average.toFixed(1)} out of 5 · ${count} ${count === 1 ? "review" : "reviews"}`;
}

export const SUPPORT_STATUS: Record<string, string> = {
  open: "Open",
  in_progress: "In progress",
  resolved: "Resolved",
  closed: "Closed",
};

export const SUPPORT_TOPICS: { id: string; label: string }[] = [
  { id: "tickets", label: "My tickets" },
  { id: "refunds", label: "Refunds and credit" },
  { id: "payments", label: "Payments" },
  { id: "organiser", label: "Selling tickets" },
  { id: "account", label: "My account" },
  { id: "other", label: "Something else" },
];

/** Copy-paste snippets for an organiser's own website. The API is served from the same origin under /api. */
export function embedSnippets(origin: string, slug: string, label = "Buy tickets") {
  const base = origin.replace(/\/$/, "");
  const safe = label.replace(/["<>&]/g, "").slice(0, 40) || "Buy tickets";
  return {
    iframe: `<iframe src="${base}/embed/${slug}" title="${safe}" width="100%" height="720" style="border:0;border-radius:16px" loading="lazy"></iframe>`,
    script: `<script src="${base}/embed.js" data-event="${slug}" async></script>`,
    button: `<script src="${base}/azantix-button.js" data-event="${slug}" data-label="${safe}" async></script>`,
    api: `curl -H "X-Api-Key: YOUR_KEY" ${base}/api/v1/public/events`,
  };
}
