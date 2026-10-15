/** Only supervisors run the door till. The server enforces this; the page only explains it. */
export const TILL_ROLES = new Set(["supervisor"]);

export function canUseTill(role?: string | null): boolean {
  return TILL_ROLES.has(String(role || "").toLowerCase());
}

export function tillRefusal(role?: string | null): string {
  const r = String(role || "").toLowerCase();
  if (r === "staff" || r === "scanner") {
    return "The door till is for supervisors only. You can keep scanning tickets at the gate; ask your supervisor to sell at the door.";
  }
  return "The door till is for supervisors only. Sign in with a supervisor gate PIN to sell at the door.";
}
