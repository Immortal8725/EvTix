/**
 * First-scan-wins CRDT for disconnected gates.
 * Merge: earliest firstScanAt wins; scanCount is max.
 * Replicated over the live-gate WebSocket hub on venue Wi-Fi (no public internet required)
 * and optionally WebRTC data channels via /signal/:eventId.
 */
export function docId(eventId, ticketId) {
  return `${eventId}:${ticketId}`;
}

export function mergeScan(a, b) {
  if (!a) return b;
  if (!b) return a;
  const first = a.firstScanAt <= b.firstScanAt ? a : b;
  return {
    ...first,
    scanCount: Math.max(a.scanCount || 0, b.scanCount || 0),
    devices: Array.from(new Set([...(a.devices || []), ...(b.devices || [])])),
  };
}

export function applyRemote(localMap, incoming) {
  const id = incoming.id || docId(incoming.eventId, incoming.ticketId);
  const next = mergeScan(localMap[id], incoming);
  return { ...localMap, [id]: { ...next, id } };
}

export function alreadyIn(localMap, ticketId) {
  return Object.values(localMap).some((d) => d.ticketId === ticketId && d.scanCount > 0);
}
