/** Vendor trades. Mirrors VendorRules on the API, which is the only judge. */
export const VENDOR_TRADES: [string, string][] = [
  ["sound", "Sound and PA"],
  ["lighting", "Lighting"],
  ["staging", "Staging and rigging"],
  ["screens", "Screens and AV"],
  ["security", "Security company"],
  ["bar", "Bar service"],
  ["catering", "Catering"],
  ["decor", "Décor and draping"],
  ["tents", "Tents and marquees"],
  ["toilets", "Mobile toilets"],
  ["power", "Generators and power"],
  ["transport", "Transport and shuttles"],
  ["cleaning", "Cleaning and waste"],
  ["medical", "Medical standby"],
  ["media", "Photo and video studio"],
];

export function tradeLabel(id: string) {
  return VENDOR_TRADES.find(([k]) => k === id)?.[1] ?? id;
}

export type VendorProfile = {
  id: string;
  businessName: string;
  trade: string;
  tradeLabel: string;
  city?: string;
  area?: string;
  about?: string;
  website?: string;
  teamSize?: number;
  vatNumber?: string;
  verified: boolean;
};

export type VendorOverview = {
  profile: VendorProfile;
  openBriefs: number;
  liveBids: number;
  awarded: number;
  escrowHeld: number;
  released: number;
};

export type Brief = {
  id: string;
  title: string;
  trade: string;
  tradeLabel: string;
  budget: number;
  description: string;
  status: string;
  eventTitle?: string;
  eventStart?: string;
  city?: string;
  organiser: string;
  bidCount: number;
  lowestQuote?: number;
  myBid?: { id: string; amount: number; status: string };
};

export type MyBid = {
  id: string;
  amount: number;
  note: string;
  status: string;
  jobId: string;
  title: string;
  trade: string;
  budget: number;
  jobStatus: string;
  eventTitle?: string;
  eventStart?: string;
  bidCount: number;
  editable: boolean;
};

export type Milestone = { id: string; title: string; amount: number; status: string; releasedAt?: string };

export type WorkJob = {
  id: string;
  title: string;
  trade: string;
  status: string;
  amount: number;
  escrowAmount: number;
  eventTitle?: string;
  eventStart?: string;
  venue?: string;
  city?: string;
  organiser: string;
  organiserPhone?: string;
  milestones: Milestone[];
};

/** "2 quotes in" — counts only; vendors never see each other's names or amounts. */
export function quotesLabel(n: number) {
  return n === 0 ? "No quotes yet" : `${n} quote${n === 1 ? "" : "s"} in`;
}

export function bidTone(status: string): "gold" | "moss" | "ember" | "mute" {
  if (status === "awarded" || status === "released") return "moss";
  if (status === "rejected" || status === "withdrawn") return "mute";
  if (status === "submitted" || status === "pending") return "gold";
  return "mute";
}
