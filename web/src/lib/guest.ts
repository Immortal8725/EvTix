/** Mirrors the server's GuestCheckoutPolicy so the web app only offers guest checkout where the API accepts it. */
export function guestAllowed(e: { queueEnabled?: boolean; bigOnsale?: boolean; studentGated?: boolean }) {
  return !e.queueEnabled && !e.bigOnsale && !e.studentGated;
}
