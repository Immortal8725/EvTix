/** Data saver, offline wallet and gate auto-sync helpers. Pure where possible so they're unit-tested. */

export const DATA_SAVER_KEY = "azantix-data-saver";
export const WALLET_KEY = "azantix.wallet.v1";

export function readOwnedWallet<T>(raw: string | null, ownerId: string | null,
  isTicket: (value: unknown) => value is T): { at: number; tickets: T[] } | null {
  if (!raw || !ownerId) return null;
  try {
    const saved = JSON.parse(raw);
    if (saved?.ownerId !== ownerId || !Number.isFinite(saved.at) || !Array.isArray(saved.tickets)) return null;
    const tickets = saved.tickets.filter(isTicket);
    return tickets.length ? { at: saved.at, tickets } : null;
  } catch {
    return null;
  }
}

/** On when the person switched it on, or when the phone asks for less data and they haven't said no. */
export function dataSaverOn(saved: string | null, saveDataHint: boolean | undefined): boolean {
  if (saved === "on") return true;
  if (saved === "off") return false;
  return saveDataHint === true;
}

/** Runs before paint so images never start loading in data-saver mode. */
export const dataSaverBootScript =
  "try{var s=localStorage.getItem('" +
  DATA_SAVER_KEY +
  "');var h=navigator.connection&&navigator.connection.saveData;if(s==='on'||(s!=='off'&&h))document.documentElement.setAttribute('data-saver','on')}catch(e){}";

export type WalletTicket = { id: string; title: string; startDateTime: string; venueName: string; ticketType: string; bookingReference: string; status: string };

/** Keep upcoming, usable tickets only, soonest first; drop anything that ended more than a day ago. */
export function walletFrom(tickets: WalletTicket[], now = Date.now()): WalletTicket[] {
  return tickets
    .filter((t) => t.status === "valid" && new Date(t.startDateTime).getTime() > now - 36 * 3600_000)
    .sort((a, b) => a.startDateTime.localeCompare(b.startDateTime))
    .slice(0, 50);
}

export function walletStamp(savedAt: number, now = Date.now()): string {
  const mins = Math.max(0, Math.round((now - savedAt) / 60000));
  if (mins < 1) return "Saved just now";
  if (mins < 60) return `Saved ${mins} min ago`;
  const h = Math.round(mins / 60);
  return h < 48 ? `Saved ${h} h ago` : `Saved ${Math.round(h / 24)} days ago`;
}

/** Gate: sync the offline queue when the signal comes back, but not more than once every 20 s, and never an empty queue. */
export function shouldAutoSync(queueLength: number, online: boolean, lastSyncAt: number, now = Date.now()): boolean {
  return online && queueLength > 0 && now - lastSyncAt >= 20_000;
}

/** "Thandi and 2 others you know are going". Only for signed-in people who switched it on; first names only. */
export function friendsLine(names: string[]): string {
  if (!names.length) return "";
  if (names.length === 1) return `${names[0]} is going`;
  if (names.length === 2) return `${names[0]} and ${names[1]} are going`;
  return `${names[0]}, ${names[1]} and ${names.length - 2} other${names.length > 3 ? "s" : ""} you know are going`;
}

