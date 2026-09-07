import { createRxDatabase } from "rxdb";
import { getRxStorageMemory } from "rxdb/plugins/storage-memory";
import { replicateWebRTC, getConnectionHandlerSimplePeer } from "rxdb/plugins/replication-webrtc";

/** Optional RxDB + WebRTC path. Wire this after `npx expo prebuild` when simple-peer/WebRTC native modules are present. */
export async function openScanDb(eventId, signalingUrl) {
  const db = await createRxDatabase({ name: "vula_gate_" + eventId, storage: getRxStorageMemory() });
  await db.addCollections({
    scans: {
      schema: {
        version: 0,
        primaryKey: "id",
        type: "object",
        properties: {
          id: { type: "string", maxLength: 80 },
          ticketId: { type: "string" },
          eventId: { type: "string" },
          firstScanAt: { type: "string" },
          scanCount: { type: "number" },
        },
        required: ["id", "ticketId", "eventId", "firstScanAt"],
      },
    },
  });
  replicateWebRTC({
    collection: db.scans,
    topic: "vula-gate-" + eventId,
    connectionHandlerCreator: getConnectionHandlerSimplePeer({ signalingServerUrl: signalingUrl }),
    pull: {},
    push: {},
  });
  return db;
}
