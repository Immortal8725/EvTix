/**
 * Shared helpers for the unified Home feed cards (Social Post cards and Event cards).
 */

function bareHandle(value: string | null | undefined): string {
  return (value || "").trim().replace(/^@+/, "").trim().toLowerCase();
}

/**
 * Header lines for a Social Post card.
 * The handle is never printed twice: when the display name is empty or is just the handle
 * (case-insensitive, with or without "@"), the bold primary line is "@handle" and the
 * secondary line leaves the handle out.
 */
export function postAuthorLines(
  authorName: string | null | undefined,
  authorHandle: string | null | undefined,
): { primary: string; showHandle: boolean; handle: string } {
  const handle = (authorHandle || "").trim().replace(/^@+/, "").trim();
  const name = (authorName || "").trim();
  const nameIsHandle = !name || (handle !== "" && bareHandle(name) === bareHandle(handle));
  if (nameIsHandle) {
    return { primary: handle ? "@" + handle : "Azantix member", showHandle: false, handle };
  }
  return { primary: name, showHandle: handle !== "", handle };
}

/** Everyday role pills (Member / Buyer / Explorer) are hidden; only meaningful badges stay. */
export function showsRoleBadge(badge: string | null | undefined): boolean {
  const b = (badge || "").trim().toUpperCase();
  if (!b) return false;
  return !["MEMBER", "BUYER", "EXPLORER", "USER"].includes(b);
}

/** Comment link under the action bar, worded the same on Social Post and Event cards. */
export function commentLinkLabel(count: number): string {
  if (count <= 0) return "Add a comment";
  if (count === 1) return "View 1 comment";
  return "View all " + count + " comments";
}
