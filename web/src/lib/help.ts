/** Help centre questions. Plain answers that match how Azantix actually works. */
export type Faq = { q: string; a: string };

export const BUYER_FAQS: Faq[] = [
  { q: "Where are my tickets?", a: "Open Azantix and tap My tickets. They are also linked in your WhatsApp or SMS confirmation. You don't need to print anything; the gate scans the QR on your phone." },
  { q: "My phone died or I have no data at the gate", a: "Gate staff can find your ticket by booking reference or the phone number you bought with. The scanner works offline too." },
  { q: "Can I get a refund?", a: "More than 2 days before doors: full refund. Between 1 and 2 days: half back in money, half as Azantix credit. Less than 1 day: full Azantix credit. If an event is cancelled, you get your money back in full." },
  { q: "How do reserved seats work?", a: "On a seated event you tap the seats you want. We hold them for 10 minutes while you pay. Your seat shows on your ticket and the gate sees it when you scan in." },
  { q: "Why is the organiser asking me questions?", a: "Some events need things like a T-shirt size or dietary needs. Every question shows why it is asked, and only that organiser sees your answers. We don't allow questions about ID numbers, health, religion, race or banking details." },
  { q: "Can I give my ticket to someone else?", a: "Yes. Open the ticket and use Transfer. The old QR stops working as soon as the new holder accepts it." },
];

export const ORGANISER_FAQS: Faq[] = [
  { q: "How do I start selling?", a: "Apply as an organiser. Once approved, create your event, add ticket types and publish. You can sell the same day." },
  { q: "When do I get paid?", a: "Payouts go to your verified bank account after the event, following the schedule on your Payouts page." },
  { q: "Can I sell reserved seats?", a: "Yes. Open your event, go to Shop, queue, seats, and drag sections and the stage into place. Each section gets its own price. Seating is optional, so leave it empty for general admission." },
  { q: "Can I ask explorers questions at checkout?", a: "Yes, up to 15 per event: short answer, pick one, or yes/no, for the whole event or one ticket type. POPIA requires a short reason for each question. Answers download with your attendee list." },
  { q: "Can I sell tickets on my own website?", a: "Yes. Under Developers you can copy a Buy tickets button or an embedded ticket box, and create API keys to list your events on your site." },
  { q: "How do reviews work?", a: "Ticket holders who were scanned in can rate your event from 1 to 5 once it ends. Reviews show on your event and organiser pages. Azantix removes reviews that break our rules." },
];
