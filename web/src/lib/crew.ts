export const CREW_ROLES = [
  { id: "sound", label: "Sound" },
  { id: "security", label: "Security" },
  { id: "bar", label: "Bar" },
  { id: "lighting", label: "Lighting" },
  { id: "doors", label: "Doors" },
] as const;

export const CREW_SHIFTS = [
  { id: "load-in", label: "Load-in" },
  { id: "doors", label: "Doors" },
  { id: "show", label: "Show" },
  { id: "strike", label: "Strike" },
] as const;

export function crewLabel(id?: string) {
  if (!id) return "";
  return CREW_ROLES.find((role) => role.id === id)?.label || CREW_SHIFTS.find((shift) => shift.id === id)?.label || id;
}
