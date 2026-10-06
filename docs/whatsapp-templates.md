# WhatsApp Utility templates for Meta / Twilio

Submit these as **Utility** templates. Body text must match exactly. Cost ~R0.14/message; a R350 GA at 3% + R3.50 is **R14.00**, which covers it.

## evtix_booking_confirmed

🎫 Booking Confirmed!

Hi {{1}}, your tickets for {{2}} are ready.

Ref {{3}}. Show your QR or tap your wristband at the gate.

## evtix_payment_failed

Azantix could not take payment for {{1}}. Your seats were released. Open the event page to try again.

## evtix_waitlist_available

A ticket is available for {{1}}. You have 30 minutes. Open Azantix now.

## evtix_refund_done

CPA refund on {{1}}: cash R{{2}}, Azantix credit R{{3}}. Your QR is void.

## evtix_stokvel_reminder

Your {{1}} stokvel is due R{{2}} this week so the group does not miss {{3}}.

## evtix_group_invite

{{1}} invited you to split tickets for {{2}}. Your share is R{{3}}. Pay in Azantix before the hold drops.

After Meta approves, paste each Content SID into `TWILIO_TPL_*`.

Every template above is sent only when that person has opted in to WhatsApp. The API gate is `WhatsAppPolicy.outbound` / `NotifyService.deliverOnWhatsApp`. A missing opt-in stores an in-app notice instead, and never calls Twilio. There is no broadcast. OTP codes stay on SMS and are a separate path.
