// Organiser tracking pixels. They load only after the buyer accepts marketing cookies (POPIA and the Meta/Google terms).
export const CONSENT_KEY = "azx-marketing-consent";
const META = /^\d{8,20}$/;
const GOOGLE = /^(G|AW|GT)-[A-Z0-9]{4,20}$/;

export type Pixels = { metaPixelId?: string | null; googleTagId?: string | null };

export function safePixels(p: Pixels | null | undefined, consent: string | null): { meta: string | null; google: string | null } {
  if (consent !== "yes" || !p) return { meta: null, google: null };
  const meta = p.metaPixelId && META.test(p.metaPixelId) ? p.metaPixelId : null;
  const google = p.googleTagId && GOOGLE.test(p.googleTagId) ? p.googleTagId : null;
  return { meta, google };
}
