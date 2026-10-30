import type { PlanSection, PlanStage } from "./seat-plan";

/** Starter layouts. The organiser picks one and then edits it; nothing here is locked in. */
export type SeatTemplate = { id: string; name: string; blurb: string; sections: Omit<PlanSection, "key">[]; stage: PlanStage | null };

const rows = (from: string, count: number, seats: number) =>
  Array.from({ length: count }, (_, i) => ({ label: String.fromCharCode(from.charCodeAt(0) + i), seats }));
const tables = (count: number, seats: number) => Array.from({ length: count }, (_, i) => ({ label: String(i + 1), seats }));

export const SEAT_TEMPLATES: SeatTemplate[] = [
  {
    id: "lecture",
    name: "Campus lecture hall",
    blurb: "Tiered rows facing the lectern · 250 seats",
    stage: { x: 50, y: 4, w: 40, label: "Lectern" },
    sections: [{ name: "Lecture hall", price: "80", colour: "#b48cf0", x: 50, y: 22, aisles: [8, 17], rows: rows("A", 10, 25), kind: "rows" }],
  },
  {
    id: "church",
    name: "Church",
    blurb: "Two blocks of pews with a centre aisle · 300 seats",
    stage: { x: 50, y: 4, w: 35, label: "Pulpit" },
    sections: [
      { name: "Left block", price: "100", colour: "#b48cf0", x: 28, y: 20, aisles: [], rows: rows("A", 15, 10), kind: "rows" },
      { name: "Right block", price: "100", colour: "#7fc8a9", x: 72, y: 20, aisles: [], rows: rows("A", 15, 10), kind: "rows" },
    ],
  },
  {
    id: "school",
    name: "School hall",
    blurb: "Flat floor, rows with a centre aisle · 400 seats",
    stage: { x: 50, y: 4, w: 50, label: "Stage" },
    sections: [{ name: "Hall", price: "60", colour: "#6fa8f5", x: 50, y: 18, aisles: [10], rows: rows("A", 20, 20), kind: "rows" }],
  },
  {
    id: "theatre",
    name: "Theatre with balcony",
    blurb: "Stalls downstairs plus a balcony · 502 seats",
    stage: { x: 50, y: 3, w: 55, label: "Stage" },
    sections: [
      { name: "Stalls", price: "350", colour: "#b48cf0", x: 50, y: 14, aisles: [5, 17], rows: rows("A", 16, 22), kind: "rows" },
      { name: "Balcony", price: "220", colour: "#f0a868", x: 50, y: 70, aisles: [12], rows: rows("A", 6, 25), kind: "rows" },
    ],
  },
  {
    id: "gala",
    name: "Gala dinner",
    blurb: "20 round tables of 10 · 200 seats",
    stage: { x: 50, y: 4, w: 30, label: "Stage" },
    sections: [{ name: "Dinner tables", price: "950", colour: "#e88aa8", x: 50, y: 22, aisles: [], rows: tables(20, 10), kind: "tables" }],
  },
];

/** Planner state from a template, with fresh keys so two uses never clash. */
export function fromTemplate(id: string): { sections: PlanSection[]; stage: PlanStage | null } | null {
  const t = SEAT_TEMPLATES.find((x) => x.id === id);
  if (!t) return null;
  const stamp = Date.now().toString(36);
  return {
    stage: t.stage ? { ...t.stage } : null,
    sections: t.sections.map((s, i) => ({ ...s, key: `t${stamp}${i}`, aisles: [...s.aisles], rows: s.rows.map((r) => ({ ...r })) })),
  };
}
