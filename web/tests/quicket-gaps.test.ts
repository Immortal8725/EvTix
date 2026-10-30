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
  assert.deepEqual(body.sections[0].layout, { x: 12, y: 34, aisles: [] });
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
