import { test } from "node:test";
import assert from "node:assert/strict";
import { fromApi, nextRowLabel, newSection, parseAisles, planProblems, seatCount, toPayload, toPercent, withAisles } from "../src/lib/seat-plan";
import { answerProblems, averageLabel, embedSnippets, questionProblems, stars, type Question } from "../src/lib/trust";
import { tabsFor } from "../src/lib/admin-tabs";
import { BUYER_FAQS, ORGANISER_FAQS } from "../src/lib/help";

test("seat planner builds a valid payload with layout and stage", () => {
  const a = newSection(0);
  const b = { ...newSection(1), name: "Balcony", price: "180", aisles: [5] };
  assert.deepEqual(planProblems([a, b]), []);
  assert.equal(seatCount([a, b]), 40);
  const body = toPayload([{ ...a, x: 12.4, y: 33.6 }, b], { x: 50, y: 5, w: 60, label: " " });
  assert.equal(body.stage?.label, "Stage");
  assert.deepEqual(body.sections[0].layout, { x: 12, y: 34, aisles: [], kind: "rows", shape: "rows", curve: 0, angle: 0, mirror: false });
  assert.equal(body.sections[1].price, 180);
  assert.deepEqual(body.sections[1].rows[0], { label: "A", seats: 10 });
  assert.equal(toPayload([a], null).stage, null);
});

test("seat planner catches problems the API would refuse", () => {
  const a = newSection(0);
  assert.match(planProblems([{ ...a, name: "" }])[0], /needs a name/);
  assert.match(planProblems([{ ...a, price: "-5" }])[0], /price/);
  assert.match(planProblems([{ ...a, rows: [{ label: "A", seats: 81 }] }])[0], /1 to 80/);
  assert.match(planProblems([{ ...a, rows: [{ label: "A", seats: 2 }, { label: "a", seats: 2 }] }])[0], /twice/);
  assert.match(planProblems([a, { ...newSection(1), name: "stalls" }])[0], /Two sections/);
});

test("rows, aisles and drag maths", () => {
  assert.equal(nextRowLabel([]), "A");
  assert.equal(nextRowLabel([{ label: "C", seats: 1 }]), "D");
  assert.equal(nextRowLabel([{ label: "Z", seats: 1 }]), "AA");
  assert.deepEqual(parseAisles("10, 4 4; x 0 99"), [4, 10]);
  const seats = [1, 2, 3, 4, 5].map((number) => ({ number }));
  assert.deepEqual(withAisles(seats, [2, 5]).map((s) => s?.number ?? null), [1, 2, null, 3, 4, 5]);
  assert.deepEqual(toPercent(150, 400, { left: 100, top: 100, width: 200, height: 200 }), { x: 25, y: 100 });
  const back = fromApi([{ id: "s1", name: "Stalls", price: 250, rows: [{ label: "A", seats: [1, 2, 3] }], layout: { x: 20, y: 40, aisles: [1] } }]);
  assert.equal(back[0].rows[0].seats, 3);
  assert.equal(back[0].x, 20);
  assert.equal(back[0].price, "250");
});

const q = (over: Partial<Question>): Question => ({ id: "q1", label: "T-shirt size?", kind: "text", options: [], required: true, purpose: "So we print the right sizes", ...over });

test("questions need a POPIA purpose and avoid sensitive data", () => {
  assert.deepEqual(questionProblems([q({})]), []);
  assert.match(questionProblems([q({ purpose: "" })])[0], /POPIA/);
  assert.match(questionProblems([q({ label: "What is your ID number?" })])[0], /sensitive/);
  assert.match(questionProblems([q({ kind: "choice", options: ["S"] })])[0], /2 to 20/);
  assert.match(questionProblems(Array.from({ length: 16 }, () => q({})))[0], /15/);
});

test("answers are checked before payment", () => {
  const choice = q({ id: "c", kind: "choice", options: ["S", "M"] });
  const yn = q({ id: "y", kind: "yesno", required: false });
  assert.deepEqual(answerProblems([choice, yn], { c: "M", y: "" }), []);
  assert.match(answerProblems([choice], { c: "" })[0], /Please answer/);
  assert.match(answerProblems([choice], { c: "XXL" })[0], /options/);
  assert.match(answerProblems([yn], { y: "maybe" })[0], /yes or no/);
});

test("review labels", () => {
  assert.equal(stars(4.4), "★★★★☆");
  assert.equal(stars(9), "★★★★★");
  assert.equal(averageLabel(null, 0), "No reviews yet");
  assert.equal(averageLabel(4.25, 1), "4.3 out of 5 · 1 review");
});

test("embed snippets point at this site and escape the label", () => {
  const s = embedSnippets("https://azantix.co.za/", "jazz-night", 'Get "tix" <now>');
  assert.match(s.iframe, /src="https:\/\/azantix\.co\.za\/embed\/jazz-night"/);
  assert.match(s.button, /azantix-button\.js" data-event="jazz-night" data-label="Get tix now"/);
  assert.match(s.script, /embed\.js" data-event="jazz-night"/);
  assert.match(s.api, /X-Api-Key/);
});

test("moderation and support tabs are super admin only; help centre has both audiences", () => {
  assert.ok(!tabsFor(false).some((t) => t.href === "/admin/reviews" || t.href === "/admin/support-requests"));
  assert.ok(tabsFor(true).some((t) => t.href === "/admin/reviews") && tabsFor(true).some((t) => t.href === "/admin/support-requests"));
  assert.ok(BUYER_FAQS.length >= 5 && ORGANISER_FAQS.length >= 5);
});

import { copyPlan, seatLabel, seatText } from "../src/lib/seat-plan";
import { SEAT_TEMPLATES, fromTemplate } from "../src/lib/seat-templates";

test("starter templates are realistic and valid", () => {
  const sizes = Object.fromEntries(SEAT_TEMPLATES.map((t) => [t.id, seatCount(fromTemplate(t.id)!.sections)]));
  assert.deepEqual(sizes, { lecture: 250, church: 300, school: 400, theatre: 502, gala: 200 });
  for (const t of SEAT_TEMPLATES) assert.deepEqual(planProblems(fromTemplate(t.id)!.sections), [], t.id);
  const gala = fromTemplate("gala")!;
  assert.equal(gala.sections[0].kind, "tables");
  assert.equal(gala.sections[0].rows.length, 20);
  assert.equal(toPayload(gala.sections, gala.stage).sections[0].layout.kind, "tables");
  assert.notEqual(fromTemplate("gala")!.sections[0].key, "", "fresh keys");
  assert.equal(fromTemplate("nope"), null);
});

test("round tables: numbering, limits and labels", () => {
  assert.equal(nextRowLabel([{ label: "9", seats: 10 }, { label: "10", seats: 10 }], "tables"), "11");
  const t = { ...newSection(0), kind: "tables" as const, rows: [{ label: "1", seats: 17 }] };
  assert.match(planProblems([t])[0], /1 to 16/);
  assert.equal(seatLabel("tables", "7", 3), "Table 7, seat 3");
  assert.equal(seatLabel("rows", "B", 7), "B7");
  assert.equal(seatText("Table 7, seat 3"), "Table 7, seat 3");
  assert.equal(seatText("B7"), "Seat B7");
});

test("a saved venue is copied into the event with new keys", () => {
  const plan = { sections: [{ id: "venue-sec", name: "Tables", price: 900, rows: [{ label: "1", seats: 10 }], layout: { x: 40, y: 30, kind: "tables" } }], stage: { label: "Stage", x: 50, y: 5, w: 30 } };
  const a = copyPlan(plan);
  assert.notEqual(a.sections[0].key, "venue-sec");
  assert.equal(a.sections[0].rows[0].seats, 10);
  assert.equal(a.sections[0].kind, "tables");
  a.sections[0].rows[0].seats = 4;
  assert.equal(plan.sections[0].rows[0].seats, 10, "editing the copy leaves the venue alone");
  assert.equal(copyPlan({ sections: [], stage: null }).stage, null);
});
