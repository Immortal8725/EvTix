import { test } from "node:test";
import assert from "node:assert/strict";
import { blankTicket, fromApi, ticketProblems, toPayload } from "../src/lib/tickets";

const good = { ...blankTicket("GA"), price: "250", quantity: "200" };

test("a new event starts with one blank ticket that must be filled in", () => {
  const p = ticketProblems([blankTicket()]);
  assert.ok(p.some((x) => /price/.test(x)));
  assert.ok(p.some((x) => /quantity/.test(x)));
});

test("free tickets are fine, negative prices and zero quantity are not", () => {
  assert.deepEqual(ticketProblems([{ ...good, price: "0" }]), []);
  assert.match(ticketProblems([{ ...good, price: "-5" }])[0], /price/);
  assert.match(ticketProblems([{ ...good, quantity: "0" }])[0], /quantity/);
  assert.match(ticketProblems([{ ...good, maxPerOrder: "0" }])[0], /max per order/);
  assert.match(ticketProblems([{ ...good, name: " " }])[0], /name/);
});

test("can't cut quantity below what's already sold", () => {
  assert.match(ticketProblems([{ ...good, quantity: "5", taken: 10 }])[0], /already sold/);
});

test("payload carries the whole standard", () => {
  const [t] = toPayload([{ ...good, description: " Floor ", maxPerOrder: "4", studentOnly: true }]);
  assert.deepEqual(t, { name: "GA", price: 250, quantity: 200, description: "Floor", maxPerOrder: 4, studentOnly: true });
});

test("edit sends ids back; removing an existing ticket takes it off sale, a new one is just dropped", () => {
  const existing = fromApi({ id: "a", name: "VIP", price: 600, quantityTotal: 40, quantitySold: 3, maxPerOrder: 4, studentOnly: false });
  assert.equal(existing.taken, 3);
  const out = toPayload([{ ...existing }, { ...existing, id: "b", removed: true }, { ...good, removed: true }]);
  assert.equal(out.length, 2);
  assert.equal((out[0] as { id?: string }).id, "a");
  assert.deepEqual(out[1], { id: "b", active: false });
});

test("you can't remove every ticket", () => {
  assert.match(ticketProblems([{ ...good, removed: true }])[0], /at least one/);
});
