// One place that builds page metadata, so every public page gets the same canonical, hreflang,
// robots, Open Graph and Twitter fields. Pure (no "@/" imports) so node:test can load it.
import type { Metadata } from "next";

/** Share card used when a page has no picture of its own (app/opengraph-image.tsx). */
export const DEFAULT_OG_IMAGE = "/opengraph-image";

const INDEX: Metadata["robots"] = {
  index: true,
  follow: true,
  googleBot: { index: true, follow: true, "max-image-preview": "large", "max-snippet": -1 },
};
const NOINDEX: Metadata["robots"] = { index: false, follow: true };

export type PageMetaInput = {
  /** The full <title>. */
  title: string;
  description: string;
  /** Path of the canonical URL, e.g. "/campus". */
  path: string;
  index?: boolean;
  image?: string;
  imageAlt?: string;
  type?: "website" | "article";
};

export function pageMeta({ title, description, path, index = true, image = DEFAULT_OG_IMAGE, imageAlt, type = "website" }: PageMetaInput): Metadata {
  const alt = imageAlt || title;
  return {
    title: { absolute: title },
    description,
    alternates: { canonical: path, languages: { "en-ZA": path, "x-default": path } },
    robots: index ? INDEX : NOINDEX,
    openGraph: { title, description, url: path, type, siteName: "Azantix", locale: "en_ZA", images: [{ url: image, width: 1200, height: 630, alt }] },
    twitter: { card: "summary_large_image", title, description, images: [image] },
  };
}
