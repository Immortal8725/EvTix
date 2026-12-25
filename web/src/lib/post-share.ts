/**
 * Links and message text for forwarding a Social Post with the paper-plane "Send to" action.
 * Notifications already deep-link to /posts?post=<id>, so forwarded posts use the same link.
 */

export function postSharePath(postId: string): string {
  return "/posts?post=" + encodeURIComponent(postId);
}

/** Reads a safe post id from the ?post= query value, or null when it is missing or malformed. */
export function linkedPostId(raw: string | null | undefined): string | null {
  const id = (raw || "").trim();
  return /^[A-Za-z0-9_-]{1,64}$/.test(id) ? id : null;
}

/** Short preview line: "@handle: caption" (caption trimmed to keep the DM tidy). */
export function postSharePreview(post: { caption?: string | null; authorName?: string | null; authorHandle?: string | null }): string {
  const who = post.authorHandle ? "@" + post.authorHandle : post.authorName || "Azantix member";
  const caption = (post.caption || "").replace(/\s+/g, " ").trim();
  const short = caption.length > 120 ? caption.slice(0, 117).trimEnd() + "…" : caption;
  return short ? who + ": " + short : "Post by " + who;
}

/** Full DM / squad message body: preview line, then the absolute post link. */
export function postShareText(
  post: { id: string; caption?: string | null; authorName?: string | null; authorHandle?: string | null },
  origin: string,
): string {
  const base = (origin || "https://www.azantix.co.za").replace(/\/+$/, "");
  return postSharePreview(post) + "\n" + base + postSharePath(post.id);
}

const URL_RE = /(https?:\/\/[^\s]+)/g;

/** Splits a chat message into plain text and http(s) links so forwarded links can be tapped. */
export function splitLinks(text: string): { text: string; href?: string }[] {
  const out: { text: string; href?: string }[] = [];
  let last = 0;
  for (const m of text.matchAll(URL_RE)) {
    const start = m.index ?? 0;
    let url = m[0];
    // Leave sentence punctuation outside the link.
    const trail = url.match(/[).,!?;:]+$/)?.[0] ?? "";
    if (trail) url = url.slice(0, -trail.length);
    if (start > last) out.push({ text: text.slice(last, start) });
    out.push({ text: url, href: url });
    last = start + url.length;
  }
  if (last < text.length) out.push({ text: text.slice(last) });
  return out.length ? out : [{ text }];
}

/** Turns a tapped link on this site into an in-app path; other sites stay absolute. */
export function linkTarget(href: string, origin: string): { href: string; internal: boolean } {
  try {
    const u = new URL(href);
    const here = new URL(origin);
    const sameSite =
      u.host === here.host ||
      u.hostname.replace(/^www\./, "") === "azantix.co.za" ||
      u.hostname === "www.azantix.co.za";
    if (sameSite && u.protocol === here.protocol || (sameSite && u.protocol === "https:")) {
      return { href: u.pathname + u.search + u.hash, internal: true };
    }
  } catch {
    /* fall through */
  }
  return { href, internal: false };
}
