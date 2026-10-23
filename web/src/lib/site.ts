/**
 * Public origin for canonical URLs. Override with NEXT_PUBLIC_SITE_URL.
 * Invites and tracking links are built on the API from PUBLIC_WEB_URL, which should match.
 */
import { canonicalOrigin } from "./seo";

/** Always www: the apex redirects there, so canonicals and shares never point at a redirect. */
export const siteUrl = canonicalOrigin();

/**
 * support@azantix.co.za is a placeholder until the mailbox exists.
 * Set NEXT_PUBLIC_SUPPORT_EMAIL to a live address and the placeholder note goes away.
 */
export const supportEmail = process.env.NEXT_PUBLIC_SUPPORT_EMAIL || "support@azantix.co.za";

export const supportEmailIsPlaceholder = supportEmail === "support@azantix.co.za";
