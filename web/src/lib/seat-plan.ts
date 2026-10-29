/** Reserved-seating planner maths, kept free of React so it can be tested. */

import { cleanShape, type ShapeLayout } from "./seat-extras";

export type PlanRow = { label: string; seats: number };
/** rows: straight rows of seats. tables: round tables, each "row" is a numbered table. */
export type SectionKind = "rows" | "tables";
export const MAX_TABLE_SEATS = 16;
export type PlanSection = {
  key: string;
  name: string;
  price: string;
  colour: string;
  x: number;
  y: number;
  aisles: number[];
  rows: PlanRow[];
  kind?: SectionKind;
  /** Hall shape for rows: straight or curved (0–100), turned by angle, mirrored for the other side of the hall. */
  shape?: "rows" | "curved";
  curve?: number;
  angle?: number;
  mirror?: boolean;
};
export type PlanStage = { x: number; y: number; w: number; label: string };

export const SECTION_COLOURS = ["#b48cf0", "#7fc8a9", "#f0a868", "#6fa8f5", "#e88aa8"];

export const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, Number.isFinite(n) ? n : lo));

/** Next row label after the last one: A, B … Z, AA. */
export function nextRowLabel(rows: PlanRow[], kind: SectionKind = "rows") {
  if (kind === "tables") return String(Math.max(0, ...rows.map((r) => Number(r.label) || 0)) + 1);
  const last = rows[rows.length - 1]?.label?.toUpperCase();
  if (!last) return "A";
  if (/^[A-Y]$/.test(last)) return String.fromCharCode(last.charCodeAt(0) + 1);
  if (last === "Z") return "AA";
  return `${last}1`;
}

export function newSection(index: number): PlanSection {
  return {
    key: `s${Date.now().toString(36)}${index}`,
    name: index === 0 ? "Stalls" : `Section ${index + 1}`,
    price: "250",
    colour: SECTION_COLOURS[index % SECTION_COLOURS.length],
    x: clamp(10 + index * 30, 0, 80),
    y: 30,
    aisles: [],
    rows: [
      { label: "A", seats: 10 },
      { label: "B", seats: 10 },
    ],
  };
}

/** "4, 8" → [4, 8]. Aisle sits after that seat number. */
export function parseAisles(text: string): number[] {
  const out = new Set<number>();
  for (const part of text.split(/[\s,;]+/)) {
    const n = Number(part);
    if (Number.isInteger(n) && n >= 1 && n <= 79) out.add(n);
  }
  return [...out].sort((a, b) => a - b).slice(0, 20);
}

/** Seats in a row with aisle gaps inserted, for drawing. */
export function withAisles<T extends { number: number }>(seats: T[], aisles: number[] = []): Array<T | null> {
  const out: Array<T | null> = [];
  for (const s of seats) {
    out.push(s);
    if (aisles.includes(s.number) && s !== seats[seats.length - 1]) out.push(null);
  }
  return out;
}

export const seatCount = (sections: PlanSection[]) =>
  sections.reduce((sum, s) => sum + s.rows.reduce((n, r) => n + (Number(r.seats) || 0), 0), 0);

/** Anything that stops the API accepting the plan, in plain words. */
export function planProblems(sections: PlanSection[]): string[] {
  const problems: string[] = [];
  const names = new Set<string>();
  sections.forEach((s, i) => {
    const name = s.name.trim() || `Section ${i + 1}`;
    if (!s.name.trim()) problems.push(`Section ${i + 1} needs a name`);
    if (names.has(name.toLowerCase())) problems.push(`Two sections are called ${name}`);
    names.add(name.toLowerCase());
    const price = Number(s.price);
    if (s.price.trim() === "" || !Number.isFinite(price) || price < 0) problems.push(`${name} needs a price of R0 or more`);
    if (!s.rows.length) problems.push(`${name} needs at least one row`);
    const labels = new Set<string>();
    s.rows.forEach((r) => {
      const label = r.label.trim().toUpperCase();
      if (!label) problems.push(`${name} has a row without a label`);
      if (labels.has(label)) problems.push(`${name} has row ${label} twice`);
      labels.add(label);
      if (s.kind === "tables") {
        if (!Number.isInteger(Number(r.seats)) || r.seats < 1 || r.seats > MAX_TABLE_SEATS) problems.push(`${name} table ${label || "?"} needs 1 to ${MAX_TABLE_SEATS} seats`);
      } else if (!Number.isInteger(Number(r.seats)) || r.seats < 1 || r.seats > 80) problems.push(`${name} row ${label || "?"} needs 1 to 80 seats`);
    });
  });
  return problems;
}

/** Body for PUT /events/{id}/seat-map. Each section becomes its own ticket type at its price. */
export function toPayload(sections: PlanSection[], stage: PlanStage | null) {
  return {
    stage: stage ? { x: Math.round(stage.x), y: Math.round(stage.y), w: Math.round(stage.w), label: stage.label.trim() || "Stage" } : null,
    sections: sections.map((s) => ({
      name: s.name.trim(),
      price: Number(s.price),
      colour: s.colour,
      rows: s.rows.map((r) => ({ label: r.label.trim().toUpperCase(), seats: Number(r.seats) })),
      layout: { x: Math.round(s.x), y: Math.round(s.y), aisles: s.kind === "tables" ? [] : s.aisles, kind: s.kind ?? "rows", ...(s.kind === "tables" ? {} : cleanShape(s)) },
    })),
  };
}

export type ApiSection = {
  id: string;
  name: string;
  price: number;
  colour?: string;
  rows: { label: string; seats: unknown[] | number }[];
  layout?: { x?: number; y?: number; aisles?: number[]; kind?: string } & ShapeLayout;
};

/** Turn the saved map back into planner state. */
export function fromApi(sections: ApiSection[] = []): PlanSection[] {
  return sections.map((s, i) => ({
    key: s.id,
    name: s.name,
    price: String(s.price ?? 0),
    colour: s.colour && s.colour !== "#e4b93b" ? s.colour : SECTION_COLOURS[i % SECTION_COLOURS.length],
    x: clamp(Number(s.layout?.x ?? 10 + i * 30), 0, 100),
    y: clamp(Number(s.layout?.y ?? 30), 0, 100),
    aisles: s.layout?.aisles ?? [],
    rows: s.rows.map((r) => ({ label: r.label, seats: Array.isArray(r.seats) ? r.seats.length : Number(r.seats) || 0 })),
    kind: s.layout?.kind === "tables" ? "tables" : "rows",
    ...(s.layout?.kind === "tables" ? {} : cleanShape(s.layout)),
  }));
}

/** What the ticket and Gate show: "B7" for rows, "Table 7, seat 3" for round tables. */
export function seatLabel(kind: string | undefined, row: string, seat: number) {
  return kind === "tables" ? `Table ${row}, seat ${seat}` : `${row}${seat}`;
}

/** A saved venue's plan (or a template) as fresh planner sections with new keys, so the event gets its own copy. */
export function copyPlan(plan: { sections?: ApiSection[]; stage?: Partial<PlanStage> | null }) {
  const sections = fromApi((plan.sections || []).map((s, i) => ({ ...s, id: `v${Date.now().toString(36)}${i}` })));
  const st = plan.stage;
  const stage: PlanStage | null = st && st.label ? { x: st.x ?? 50, y: st.y ?? 6, w: st.w ?? 50, label: st.label } : null;
  return { sections, stage };
}

/** Pointer position inside the canvas as 0–100 percentages. */
export function toPercent(clientX: number, clientY: number, rect: { left: number; top: number; width: number; height: number }) {
  return {
    x: clamp(((clientX - rect.left) / Math.max(1, rect.width)) * 100, 0, 100),
    y: clamp(((clientY - rect.top) / Math.max(1, rect.height)) * 100, 0, 100),
  };
}

/** Seat line for tickets and Gate: "Seat B7", or "Table 7, seat 3" as is. */
export const seatText = (label: string) => (/^table /i.test(label) ? label : `Seat ${label}`);
