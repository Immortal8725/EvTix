/**
 * Pure helpers for keeping the signed-in person's session apart from a door-staff (event PIN) session.
 *
 * Unlocking the scanner or door till with a phone + PIN returns a token locked to one event and one gate
 * role. It used to overwrite the person's own session, so the header showed "Gate staff", the stored user
 * had no granted roles, and admin pages refused. The staff token now lives in its own slot and is only
 * sent to the gate endpoints.
 */

/** Endpoints that the event staff token is for. Everything else uses the person's own session. */
const STAFF_PATHS = ["/api/v1/scan", "/api/v1/gate", "/api/v1/door"];

export function isStaffPath(path: string) {
  const p = path.split("?")[0];
  return STAFF_PATHS.some((s) => p === s || p.startsWith(s + "/"));
}

/** Which bearer token a request should carry. */
export function tokenFor(path: string, main: string | null, staff: string | null) {
  if (staff && isStaffPath(path)) return staff;
  return main;
}

/**
 * True when the stored user is not a real account view and must be re-read from /users/me:
 * the old door-unlock placeholder ({ id: "gate" }) or a user saved without its granted roles.
 */
export function needsUserRefresh(user: { id?: string; roles?: string[] } | null | undefined) {
  if (!user) return false;
  return user.id === "gate" || !Array.isArray(user.roles);
}
