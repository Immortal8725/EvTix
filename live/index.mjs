import Fastify from "fastify";
import cors from "@fastify/cors";
import websocket from "@fastify/websocket";
import Redis from "ioredis";
import { Kafka } from "kafkajs";
import { createClient } from "@clickhouse/client";

const PORT = Number(process.env.LIVE_PORT || 18083);
const REDIS = process.env.REDIS_URL || "redis://127.0.0.1:6379";
const KAFKA_BOOTSTRAP = process.env.KAFKA_BOOTSTRAP || "";
const CH_URL = process.env.CLICKHOUSE_URL || "";

const rooms = new Map();
const memory = new Map();

function bump(eventId, payload) {
  const cur = memory.get(eventId) || { scannedIn: 0, timeline: {}, gates: {}, recent: [] };
  if (payload.result === "valid" || payload.result === "duplicate") {
    if (payload.result === "valid") cur.scannedIn += 1;
    const gate = payload.gate || "Main";
    cur.gates[gate] = (cur.gates[gate] || 0) + 1;
    cur.recent.unshift({ at: payload.at, gate, result: payload.result });
    cur.recent = cur.recent.slice(0, 40);
  }
  memory.set(eventId, cur);
  const sockets = rooms.get(eventId) || [];
  const msg = JSON.stringify({ type: "gate.scanned", ...payload, live: cur });
  for (const ws of sockets) {
    try {
      ws.send(msg);
    } catch {
      /* closed */
    }
  }
}

async function persistClickHouse(payload) {
  if (!ch) return;
  try {
    await ch.insert({
      table: "gate_scans",
      values: [
        {
          event_id: payload.eventId,
          ticket_id: payload.ticketId || "00000000-0000-0000-0000-000000000000",
          gate: payload.gate || "Main",
          result: payload.result || "valid",
          scanned_at: payload.at ? payload.at.replace("T", " ").replace("Z", "") : new Date().toISOString(),
        },
      ],
      format: "JSONEachRow",
    });
  } catch (e) {
    console.warn("ClickHouse insert failed", e.message);
  }
}

let ch = null;
if (CH_URL) {
  ch = createClient({ url: CH_URL });
  await ch.command({
    query: `CREATE TABLE IF NOT EXISTS gate_scans (
      event_id UUID, ticket_id UUID, gate String, result String, scanned_at DateTime64(3)
    ) ENGINE = MergeTree ORDER BY (event_id, scanned_at)`,
  }).catch((e) => console.warn("ClickHouse DDL", e.message));
  await ch.command({
    query: `CREATE TABLE IF NOT EXISTS ticket_purchases (
      event_id UUID, order_id UUID, amount Decimal(12,2), currency LowCardinality(String), purchased_at DateTime64(3)
    ) ENGINE = MergeTree ORDER BY (event_id, purchased_at)`,
  }).catch((e) => console.warn("ClickHouse DDL", e.message));
}

const redis = new Redis(REDIS);
const app = Fastify({ logger: false });
await app.register(cors, { origin: true });
await app.register(websocket);

app.get("/health", async () => ({
  ok: true,
  service: "vula-live",
  kafka: Boolean(KAFKA_BOOTSTRAP),
  clickhouse: Boolean(ch),
}));

app.get("/live/:eventId", { websocket: true }, (socket, req) => {
  const eventId = req.params.eventId;
  const list = rooms.get(eventId) || [];
  list.push(socket);
  rooms.set(eventId, list);
  socket.send(JSON.stringify({ type: "hello", live: memory.get(eventId) || { scannedIn: 0, gates: {}, recent: [] } }));
  socket.on("close", () => {
    rooms.set(
      eventId,
      (rooms.get(eventId) || []).filter((s) => s !== socket),
    );
  });
});

app.get("/analytics/events/:eventId", async (req) => {
  const eventId = req.params.eventId;
  if (ch) {
    try {
      const rows = await ch.query({
        query: `SELECT countIf(result='valid') AS scanned, groupArray(gate) FROM gate_scans WHERE event_id = {id:UUID}`,
        query_params: { id: eventId },
        format: "JSONEachRow",
      });
      const data = await rows.json();
      return { source: "clickhouse", eventId, rows: data, live: memory.get(eventId) || {} };
    } catch (e) {
      return { source: "memory", error: e.message, live: memory.get(eventId) || {} };
    }
  }
  return { source: "memory", eventId, live: memory.get(eventId) || { scannedIn: 0, gates: {}, recent: [] } };
});

const meshPeers = new Map();
app.post("/signal/:eventId", async (req, reply) => {
  const eventId = req.params.eventId;
  const body = req.body || {};
  const list = meshPeers.get(eventId) || [];
  list.push({ ...body, at: Date.now() });
  meshPeers.set(eventId, list.slice(-40));
  return { peers: list.filter((p) => p.deviceId !== body.deviceId) };
});
app.get("/signal/:eventId", async (req) => ({ peers: meshPeers.get(req.params.eventId) || [] }));

async function handlePayload(raw) {
  let payload;
  try {
    payload = typeof raw === "string" ? JSON.parse(raw) : raw;
  } catch {
    return;
  }
  const topic = payload.topic || "";
  if (topic === "gate.scanned" || payload.ticketId) {
    bump(payload.eventId, payload);
    await persistClickHouse(payload);
  }
}

async function consumeRedis() {
  let last = "0-0";
  for (;;) {
    try {
      const res = await redis.xread("BLOCK", 5000, "STREAMS", "vula.gate.scanned", "vula.ticket.purchased", last, last);
      if (!res) continue;
      for (const [, entries] of res) {
        for (const [id, fields] of entries) {
          last = id;
          const payload = fields[1] || fields.payload;
          await handlePayload(payload);
        }
      }
    } catch (e) {
      console.warn("Redis XREAD", e.message);
      await new Promise((r) => setTimeout(r, 1500));
    }
  }
}

consumeRedis();

if (KAFKA_BOOTSTRAP) {
  const kafka = new Kafka({ clientId: "vula-live", brokers: KAFKA_BOOTSTRAP.split(",") });
  const consumer = kafka.consumer({ groupId: "vula-live" });
  consumer.connect()
    .then(() => consumer.subscribe({ topic: "gate.scanned", fromBeginning: false }))
    .then(() => consumer.subscribe({ topic: "ticket.purchased", fromBeginning: false }))
    .then(() => consumer.run({
      eachMessage: async ({ message }) => handlePayload(message.value?.toString() || "{}"),
    }))
    .catch((e) => console.warn("Kafka consumer", e.message));
}

await app.listen({ port: PORT, host: "0.0.0.0" });
console.log("Azantix live-gate on :" + PORT);
