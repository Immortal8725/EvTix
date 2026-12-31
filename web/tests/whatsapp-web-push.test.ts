import { test } from "node:test";
import assert from "node:assert/strict";
import {
  bookingAlertMessage,
  normaliseSaPhone,
  restaurantReservationMessage,
  rsvpInviteMessage,
  tableConfirmationMessage,
  whatsAppLink,
} from "../src/lib/whatsapp";
import { pushStatusMessage, PUSH_FALLBACK_MESSAGE, urlBase64ToUint8Array } from "../src/lib/web-push";

test("normalises South African phone numbers to 27XXXXXXXXX", () => {
  assert.equal(normaliseSaPhone("0821234567"), "27821234567");
  assert.equal(normaliseSaPhone("082 123 4567"), "27821234567");
  assert.equal(normaliseSaPhone("(082) 123-4567"), "27821234567");
  assert.equal(normaliseSaPhone("+27 82 123 4567"), "27821234567");
  assert.equal(normaliseSaPhone("+27821234567"), "27821234567");
  assert.equal(normaliseSaPhone("27821234567"), "27821234567");
  assert.equal(normaliseSaPhone("0027 82 123 4567"), "27821234567");
  assert.equal(normaliseSaPhone("821234567"), "27821234567");
  assert.equal(normaliseSaPhone("012 345 6789"), "27123456789");
});

test("rejects missing or invalid numbers", () => {
  for (const bad of [null, undefined, "", "   ", "12345", "08212345", "08212345678", "+1 415 555 0100", "call me", "0921234567", "+27 082 123 4567"]) {
    assert.equal(normaliseSaPhone(bad as string | null | undefined), null, String(bad));
  }
});

test("builds wa.me links and falls back to the contact picker", () => {
  assert.equal(whatsAppLink("Hi there", "082 123 4567"), "https://wa.me/27821234567?text=Hi%20there");
  assert.equal(whatsAppLink("Hi there", "+27 82 123 4567"), "https://wa.me/27821234567?text=Hi%20there");
  assert.equal(whatsAppLink("Hi there"), "https://wa.me/?text=Hi%20there");
  assert.equal(whatsAppLink("Hi there", "not a number"), "https://wa.me/?text=Hi%20there");
  assert.equal(whatsAppLink("Line 1\nLine 2 & more"), "https://wa.me/?text=Line%201%0ALine%202%20%26%20more");
});

test("RSVP invite message includes title, date, venue and link", () => {
  const msg = rsvpInviteMessage({
    title: "Lerato's 30th",
    url: "https://www.azantix.co.za/rsvp/lerato-30",
    eventDateLabel: "Sat, 10 Jan, 18:00",
    venueName: "The Venue",
    city: "Pretoria",
    themeLabel: "All White",
    hostName: "Lerato",
  });
  assert.match(msg, /Lerato invites you to Lerato's 30th!/);
  assert.match(msg, /When: Sat, 10 Jan, 18:00/);
  assert.match(msg, /The Venue, Pretoria/);
  assert.match(msg, /Theme: All White/);
  assert.match(msg, /RSVP & pick your table: https:\/\/www\.azantix\.co\.za\/rsvp\/lerato-30/);
  const link = whatsAppLink(msg);
  assert.ok(link.startsWith("https://wa.me/?text="));
  assert.equal(decodeURIComponent(link.split("text=")[1]), msg);
});

test("table confirmation message names the table when seated", () => {
  const seated = tableConfirmationMessage({ title: "Garden Party", url: "https://www.azantix.co.za/rsvp/garden", tableName: "Table 4", status: "GOING", partySize: 3 });
  assert.match(seated, /Table confirmed: Table 4 at Garden Party/);
  assert.match(seated, /Party of 3/);
  const waiting = tableConfirmationMessage({ title: "Garden Party", url: "u", status: "WAITLIST" });
  assert.match(waiting, /waitlist/);
});

test("booking alert message summarises the quote request", () => {
  const msg = bookingAlertMessage({
    serviceTitle: "Wedding DJ",
    shopName: "Beat Masters",
    requestedDateLabel: "Sat 14 Feb 2026",
    city: "Johannesburg",
    budgetLabel: "R5 000",
    notes: "Outdoor setup",
    status: "PENDING",
    direction: "OUTGOING",
    url: "https://www.azantix.co.za/messages/t1",
  });
  assert.match(msg, /Following up on my quote request for Wedding DJ/);
  assert.match(msg, /Service: Wedding DJ/);
  assert.match(msg, /Where: Johannesburg/);
  assert.match(msg, /Budget: R5 000/);
  assert.match(msg, /Notes: Outdoor setup/);
  const accepted = bookingAlertMessage({ serviceTitle: "Wedding DJ", status: "ACCEPTED", direction: "INCOMING" });
  assert.match(accepted, /accepted your quote request/);
});

test("restaurant reservation message includes venue, date/time, party size and link", () => {
  const msg = restaurantReservationMessage({ venueName: "Kream Lounge", url: "https://www.azantix.co.za/rsvp/kream", date: "2026-01-10", time: "19:00", partySize: 4, tableName: "Patio 2" });
  assert.match(msg, /Table reservation at Kream Lounge/);
  assert.match(msg, /When: 2026-01-10 at 19:00/);
  assert.match(msg, /Party of 4/);
  assert.match(msg, /Preferred table: Patio 2/);
  assert.match(msg, /Details: https:\/\/www\.azantix\.co\.za\/rsvp\/kream/);
});

test("push status falls back to the friendly in-app + WhatsApp message", () => {
  assert.equal(pushStatusMessage({ signedIn: true, support: "supported", configured: false, enabled: false }).startsWith(PUSH_FALLBACK_MESSAGE), true);
  assert.match(pushStatusMessage({ signedIn: true, support: "unsupported", configured: true, enabled: false }), /In-app notifications & WhatsApp alerts are active/);
  assert.match(pushStatusMessage({ signedIn: false, support: "supported", configured: true, enabled: false }), /Sign in/);
  assert.match(pushStatusMessage({ signedIn: true, support: "supported", configured: true, enabled: true }), /Browser push is on/);
  assert.deepEqual(Array.from(urlBase64ToUint8Array("AQID")), [1, 2, 3]);
});
