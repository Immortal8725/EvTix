import type { Metadata } from "next";
import Link from "next/link";
import { pageMeta } from "@/lib/page-meta";
import { supportEmail } from "@/lib/site";
import { LegalDraftNotice } from "@/components/legal-draft";
import { CookieChoice } from "@/components/ad-slot";

export const metadata: Metadata = pageMeta({
  title: "Privacy notice (POPIA) | Azantix",
  description: "How Azantix collects, uses and protects your personal information under South Africa's POPIA, and how to ask us to delete it.",
  path: "/privacy",
});

export default function PrivacyPage() {
  return (
    <article className="mx-auto max-w-2xl space-y-6">
      <p className="text-xs uppercase tracking-[0.2em] text-gold">POPIA</p>
      <h1 className="font-display text-5xl">Privacy notice</h1>
      <p className="text-paper/70">
        Azantix processes personal information under South Africa’s Protection of Personal Information Act (POPIA).
        This page is the notice. You can read it without signing in.
      </p>
      <LegalDraftNotice />

      <section className="card space-y-3 p-5">
        <h2 className="font-display text-2xl">What we keep</h2>
        <ul className="list-disc space-y-2 pl-5 text-sm text-paper/75">
          <li>Your mobile number, and the name you choose to give us, so we can sign you in and deliver a ticket.</li>
          <li>Orders, tickets, and the payment reference a bank or card provider sends back.</li>
          <li>A campus email, only after you ask for a code at a real university domain. The code expires and is not logged. You remain an Explorer.</li>
          <li>A city you type, and activities you choose (such as soccer, drama, or singing), so we can show events at places in that city. If you turn on city notices, we use that same saved city to tell you when an event is published or updated there. The notice names the event, the city, and whether it is free or paid. It is off until you turn it on, and you can turn it off. City notices do not read your GPS or device location.</li>
          <li>If you allow it, your current location is read once in that visit to draw nearby events on a map. It is not stored, it is not kept as a trail, and it is not used to send WhatsApp or other notices. If you refuse, the map uses the city you already saved. An organiser can also set one pin for a venue that is not on Google Maps. That pin is a single point for the event, not a record of where you went. A heat layer on that map can be turned off. It is warmer where more of those events sit together and where more people have marked interested. The map opens on every upcoming event in South Africa, so you do not need to share a location to use it. If you choose Near me, it uses that session location, and if you choose My saved city it uses the city you saved. Events with no pinned venue glow at their city centre, which is a point for the heat layer and not a venue. None of this sends a notice.</li>
          <li>If you mark an event interested, we keep that choice against your account so the map can show how many people are interested. The map shows the count. It does not show who those people are.</li>
          <li>Whether you opted in to WhatsApp. That is a booking confirmation, one digest, or a single notice about one event in your city. It is not a message for every nearby event, and it is not sent unless you opted in.</li>
          <li>RSVPs and table seating: your RSVP answer (going, maybe, not going or waitlist), your party size, the table you claimed or were given, and any note or theme choice you add. If you leave <strong>Show my name &amp; table to other guests</strong> on, other guests of that event can see your name and table. If you switch it off, other guests see you as <strong>Private guest</strong>, while the host still sees your real name so they can seat you. Restaurant table reservations keep your name, party size, time and contact details for the restaurant.</li>
          <li>Optional GPS location pins: a host, organiser, restaurant, shop, service or church can choose to save one pin or Google Maps link for their venue, so visitors can tap <strong>Get directions</strong>. The pin describes the venue, not where you are. If you tap <strong>Use my current location</strong> while setting up a venue, your device asks your permission first and only that one point is saved.</li>
          <li>Ratings, written reviews and review photos you post for events, organisers, restaurants, shops, services and public churches or gatherings. Your display name, @handle, star rating, review and photo are shown publicly with the listing. You cannot rate your own listing.</li>
          <li>Shops, Services, Restaurants and Churches: the public details a business or ministry adds to its profile (name, description, photos, menu or price list, city and venue pin), and quote or booking requests you send them, including your message, dates and contact details, which are shared with that business so it can reply.</li>
          <li>Whether a Restaurant, Shop, Service, Church or Organiser has been given a Verified badge by an Azantix admin.</li>
          <li>Gate results for the event you attend: whether a ticket was accepted, and at which gate. That is how we stop a ticket being used twice.</li>
          <li>If you turn on nearby alerts, one rough area: the nearest town and a 5 km square, and when it last changed. Your phone or browser rounds the position before sending it, each new area replaces the last, and switching off deletes it. We use it only to send at most one message per new area (and three a day) about upcoming events there from organisers, artists, venues and societies you follow or categories you chose. You can delete it in Messages &gt; Nearby alerts.</li>
        </ul>
      </section>

      <section className="card space-y-3 p-5">
        <h2 className="font-display text-2xl">What we do not keep</h2>
        <ul className="list-disc space-y-2 pl-5 text-sm text-paper/75">
          <li>We do not store a trail of where you, or a student, have been. We do not record your GPS path. A location you allow for the nearby map stays on that screen for the visit and is then discarded.</li>
          <li>We do not store or log one-time sign-in codes, or campus codes. A code is checked as a hash, then discarded. It expires after 5 minutes.</li>
          <li>We do not show staff phone numbers or a shared demo code on the sign-in page.</li>
        </ul>
      </section>

      <section className="card space-y-3 p-5">
        <h2 className="font-display text-2xl">Why, and who sees it</h2>
        <p className="text-sm text-paper/75">
          We use this information to sell and deliver tickets, to limit fraud, and so gate staff can check a ticket at the door.
          You see your own tickets. The organiser of an event sees sales and gate totals for that event, not a map of your movements.
          A bank or card provider sees a payment only when you pay them. If the payment provider has not confirmed it, the order stays unpaid. This app cannot mark an order paid on its own. A free ticket is a claim, not a payment.
        </p>
      </section>

      <section className="card space-y-3 p-5">
        <h2 className="font-display text-2xl">Your choices</h2>
        <p className="text-sm text-paper/75">
          You can correct your name from your profile after you sign in. You can change the <strong>Show my name &amp; table to other guests</strong> setting on each RSVP, and you can edit or remove a review you posted. On the nearby map you can allow location for that visit, or use the city you saved. City notices stay off until you turn them on from Campus, and you can turn them off there again.
        </p>
      </section>

      <section id="cookies" className="card space-y-3 p-5">
        <h2 className="font-display text-2xl">Cookies, Google ads and organiser pixels</h2>
        <p className="text-sm text-paper/75">
          Our Stories (blog) pages may show adverts from Google AdSense. Google, as a separate responsible party, uses cookies and similar
          technology to show ads, limit how often you see them and measure them. These ads can be based on your earlier visits to this and
          other websites. Some event pages also carry the organiser&apos;s Meta pixel or Google tag.
        </p>
        <p className="text-sm text-paper/75">
          None of this loads until you tap Allow, and it never appears on checkout, ticket, account, organiser or admin pages. If you tap
          No thanks, the pages work the same, just without these cookies. Ads never use your tickets, orders or phone number.
        </p>
        <p className="text-sm text-paper/75">
          You can see how Google uses this information at{" "}
          <a className="underline" href="https://policies.google.com/technologies/partner-sites" target="_blank" rel="noopener noreferrer">policies.google.com/technologies/partner-sites</a>
          {" "}and switch off personalised ads at{" "}
          <a className="underline" href="https://adssettings.google.com" target="_blank" rel="noopener noreferrer">adssettings.google.com</a>.
        </p>
        <CookieChoice />
      </section>

      <section id="delete" className="card space-y-3 p-5">
        <h2 className="font-display text-2xl">Deleting your account and data</h2>
        <p className="text-sm text-paper/75">
          Under POPIA you can ask us to see, correct or delete the personal information we hold about you. To delete it, open{" "}
          <Link href="/account/delete" className="text-gold hover:underline">Delete my account and data</Link>, or use Profile → Delete my account in the app.
        </p>
        <ul className="list-disc space-y-2 pl-5 text-sm text-paper/75">
          <li>An Azantix super admin handles every request, normally within 30 days. You can see where your request stands on the same page, and you can withdraw it while it is open.</li>
          <li>We first make sure nothing is still owed: tickets for upcoming events must be used, transferred or refunded, and an organiser&apos;s open payouts and upcoming events must be settled.</li>
          <li>We then remove your name, number, email, ID number, passcode, campus details, saved city, follows, interests, wristband and gate PINs, photos you posted, and any crew, vendor or affiliate profile and bank details.</li>
          <li>Your RSVPs, quote and booking requests, and ratings and reviews stay linked only to the closed account, which no longer carries your name or number. If you want a review, review photo or a shop, service, restaurant or church profile you own removed as well, say so in your request (or email support) and we will remove it.</li>
          <li><strong>How to delete:</strong> sign in, open Profile → Delete my account, or go straight to the Delete my account and data page, tick the confirmation and tap Request deletion. If you can no longer sign in with your number, email support and we will verify you another way.</li>
          <li><strong>Retention:</strong> deletion is normally completed within 30 days. We keep orders, payments, refunds, payouts and invoices for as long as tax and anti-fraud law requires (normally five years), without your name on them. Backups are overwritten on their normal cycle.</li>
          <li>We keep orders, payments, refunds, payouts and invoices for as long as tax and anti-fraud law requires (normally five years), but they no longer name you. The account is closed and cannot be signed in to again.</li>
          <li>If we cannot delete something, we tell you why. You may also complain to the Information Regulator (inforegulator.org.za).</li>
        </ul>
      </section>

      <p className="text-sm text-paper/75">
        <Link href="/terms" className="text-gold hover:underline">Terms of use</Link>
      </p>

      <p className="text-sm text-paper/75">
        Questions: <a className="text-gold hover:underline" href={`mailto:${supportEmail}`}>{supportEmail}</a>
        .
      </p>

      <p className="text-sm">
        <Link href="/login" className="text-gold hover:underline">
          Back to sign in
        </Link>
      </p>
    </article>
  );
}
