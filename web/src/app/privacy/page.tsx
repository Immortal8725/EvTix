import Link from "next/link";

export default function PrivacyPage() {
  return (
    <article className="mx-auto max-w-2xl space-y-6">
      <p className="text-xs uppercase tracking-[0.2em] text-gold">POPIA</p>
      <h1 className="font-display text-5xl">Privacy notice</h1>
      <p className="text-paper/70">
        EvTix processes personal information under South Africa’s Protection of Personal Information Act (POPIA).
        This page is the notice. You can read it without signing in.
      </p>

      <section className="card space-y-3 p-5">
        <h2 className="font-display text-2xl">What we keep</h2>
        <ul className="list-disc space-y-2 pl-5 text-sm text-paper/75">
          <li>Your mobile number, and the name you choose to give us, so we can sign you in and deliver a ticket.</li>
          <li>Orders, tickets, and the payment reference a bank or card provider sends back.</li>
          <li>A campus email, only after you ask for a code at a real university domain. The code expires and is not logged. You remain a buyer.</li>
          <li>A city you type, and activities you choose (such as soccer, drama, or singing), so we can show events at places in that city. If you turn on city notices, we use that same city to tell you when an event is published or updated there. The notice names the event, the city, and whether it is free or paid. It is off until you turn it on, and you can turn it off. We do not keep a trail of where you have been, and we do not read your GPS or device location.</li>
          <li>Whether you opted in to WhatsApp. That is a booking confirmation, one digest, or a single notice about one event in your city. It is not a message for every nearby event, and it is not sent unless you opted in.</li>
          <li>Gate results for the event you attend: whether a ticket was accepted, and at which gate. That is how we stop a ticket being used twice.</li>
        </ul>
      </section>

      <section className="card space-y-3 p-5">
        <h2 className="font-display text-2xl">What we do not keep</h2>
        <ul className="list-disc space-y-2 pl-5 text-sm text-paper/75">
          <li>We do not store a trail of where you, or a student, have been. We do not record your GPS path.</li>
          <li>We do not store or log one-time sign-in codes, or campus codes. A code is checked as a hash, then discarded. It expires after 5 minutes.</li>
          <li>We do not show staff phone numbers or a shared demo code on the sign-in page.</li>
        </ul>
      </section>

      <section className="card space-y-3 p-5">
        <h2 className="font-display text-2xl">Why, and who sees it</h2>
        <p className="text-sm text-paper/75">
          We use this information to sell and deliver tickets, to limit fraud, and so gate staff can check a ticket at the door.
          You see your own tickets. The organiser of an event sees sales and gate totals for that event, not a map of your movements.
          A bank or card provider sees a payment only when you pay them. If Peach, Paystack, or M-Pesa is not configured, the order stays unpaid. This app cannot mark an order paid on its own. A free ticket is a claim, not a payment.
        </p>
      </section>

      <section className="card space-y-3 p-5">
        <h2 className="font-display text-2xl">Your choices</h2>
        <p className="text-sm text-paper/75">
          You can correct your name from your profile after you sign in. City notices stay off until you turn them on from Campus, and you can turn them off there again.
        </p>
      </section>

      <p className="text-sm">
        <Link href="/login" className="text-gold hover:underline">
          Back to sign in
        </Link>
      </p>
    </article>
  );
}
