import type { Metadata } from "next";

/** Robots directives set explicitly per page: a page-level `robots` replaces the layout's, so
 * indexable pages repeat the large-image-preview directive rather than relying on inheritance. */
export const ROBOTS_INDEX: Metadata["robots"] = {
  index: true,
  follow: true,
  googleBot: { index: true, follow: true, "max-image-preview": "large", "max-snippet": -1 },
};
export const ROBOTS_NOINDEX: Metadata["robots"] = { index: false, follow: true };
