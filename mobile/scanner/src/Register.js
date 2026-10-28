import { useCallback, useEffect, useRef, useState } from "react";
import { Text, TextInput, View } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { CameraView } from "expo-camera";
import { api } from "./api";
import { readCardUid } from "./nfc";
import { attendanceItem, cardValue, enqueueAttendance, tone, whenLabel } from "./logic";
import { Btn, Card, Kicker } from "./ui";

const CARD_BARCODES = ["code128", "code39", "ean13", "pdf417", "qr"];
const QKEY = (eventId) => `vula.attendance.queue.${eventId}`;

/**
 * Attendance register for free campus events: scan a student card (barcode or NFC), link an unknown card once to a
 * student number, or tick a student by number. Works offline; the queue syncs and the server drops duplicates.
 */
export default function Register({ t, session, nfcReady, onResult }) {
  const [info, setInfo] = useState(null);
  const [queue, setQueue] = useState([]);
  const [scanning, setScanning] = useState(false);
  const [number, setNumber] = useState("");
  const [pendingCard, setPendingCard] = useState(null);
  const [note, setNote] = useState("");
  const last = useRef({ v: "", at: 0 });
  const queueRef = useRef([]); // latest queue, so rapid offline scans and a sync in flight never drop items
  const eventId = session.event.id;
  const input = { borderColor: t.line, borderWidth: t.borderWidth, color: t.text, backgroundColor: t.input, padding: 12, borderRadius: 12, fontSize: 18 * t.scale };
  const post = (path, body) => api(path, { token: session.token, method: "POST", body });

  const save = useCallback(async (q) => {
    queueRef.current = q;
    setQueue(q);
    await AsyncStorage.setItem(QKEY(eventId), JSON.stringify(q)).catch(() => {});
  }, [eventId]);

  const sync = useCallback(async (q) => {
    if (!q.length) return;
    try {
      const r = await post("/api/v1/gate/attendance/sync", { items: q });
      const sent = new Set(q.map((x) => x.clientId));
      await save(queueRef.current.filter((x) => !sent.has(x.clientId))); // keep anything queued while syncing
      setNote(`Synced ${r.accepted ?? q.length} offline check-ins`);
    } catch {
      /* still offline; try again later */
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [save]);

  useEffect(() => {
    api("/api/v1/gate/attendance/session", { token: session.token }).then(setInfo).catch(() => {});
    AsyncStorage.getItem(QKEY(eventId)).then((s) => {
      const q = JSON.parse(s || "[]");
      queueRef.current = q;
      setQueue(q);
      sync(q);
    }).catch(() => {});
    const i = setInterval(() => AsyncStorage.getItem(QKEY(eventId)).then((s) => sync(JSON.parse(s || "[]"))).catch(() => {}), 30000);
    return () => clearInterval(i);
  }, [eventId, session.token, sync]);

  async function offline(item, label) {
    await save(enqueueAttendance(queueRef.current, item));
    onResult({ tone: "warn", text: `Offline: ${label} saved, will sync` });
  }

  async function card(raw, kind) {
    const v = cardValue(raw);
    if (!v) return setNote("Card not readable. Try again or type the student number.");
    const now = Date.now();
    if (last.current.v === v && now - last.current.at < 3000) return;
    last.current = { v, at: now };
    const item = attendanceItem("card", { card: v, cardKind: kind });
    try {
      const r = await post("/api/v1/gate/attendance/card", { card: v, kind, clientId: item.clientId });
      if (r.needsLink) {
        setPendingCard({ card: v, kind });
        setNote(r.message || "New card. Type the student number once to link it.");
        return;
      }
      onResult({ tone: tone(r.severity), text: [r.firstName, r.message].filter(Boolean).join(" · ") });
    } catch (e) {
      if (/network|timeout|fetch/i.test(e.message)) return offline(item, "card");
      setNote(e.message);
    }
  }

  async function tick() {
    const n = number.trim();
    if (n.length < 4) return setNote(students ? "Type the student number" : "Type their phone number");
    try {
      if (pendingCard) {
        const r = await post("/api/v1/gate/attendance/card/link", { ...pendingCard, studentNumber: n });
        setPendingCard(null);
        onResult({ tone: tone(r.severity || "green"), text: r.message || "Card linked and marked present" });
      } else {
        const item = attendanceItem("manual", { studentNumber: n });
        try {
          const r = await post("/api/v1/gate/attendance/manual", { studentNumber: n, clientId: item.clientId });
          onResult({ tone: tone(r.severity), text: [r.firstName, r.message].filter(Boolean).join(" · ") });
        } catch (e) {
          if (/network|timeout|fetch/i.test(e.message)) return offline(item, n);
          throw e;
        }
      }
      setNumber("");
      setNote("");
    } catch (e) {
      setNote(e.message);
    }
  }

  const s = info?.session;
  const students = !!info?.studentsOnly; // student cards and numbers only on Students-only events
  return (
    <View style={{ gap: 10 }}>
      <Card t={t}>
        <Kicker t={t}>Register</Kicker>
        <Text style={{ color: t.text, fontSize: 16 * t.scale }}>
          {info?.series
            ? s ? `${info.running ? "Now" : "Today"}: session ${whenLabel(s.startsAt)}` : "No session of this series today"
            : students ? "Students-only register" : "Event register"}
        </Text>
        {queue.length > 0 && <Text style={{ color: t.warn }}>{queue.length} offline check-ins waiting to sync</Text>}
      </Card>
      {students && scanning ? (
        <CameraView style={{ height: 220, borderRadius: 16, overflow: "hidden" }} barcodeScannerSettings={{ barcodeTypes: CARD_BARCODES }} onBarcodeScanned={(e) => card(e.data, "barcode")} />
      ) : null}
      {students && <Btn t={t} label={scanning ? "Stop card camera" : "Scan student card"} onPress={() => setScanning((v) => !v)} />}
      {students && nfcReady && <Btn t={t} ghost label="Tap student card (NFC)" onPress={async () => { const uid = await readCardUid().catch(() => null); if (uid) card(uid, "nfc"); }} />}
      <Text style={{ color: t.muted }}>{pendingCard ? "Link this card: type the student number" : students ? "No card? Tick by student number" : "Tick by phone number (or scan their ticket)"}</Text>
      <TextInput style={input} value={number} onChangeText={setNumber} placeholder={students ? "Student number" : "Phone number"} placeholderTextColor={t.muted} autoCapitalize="characters" />
      <Btn t={t} label={pendingCard ? "Link card and mark present" : "Mark present"} onPress={tick} />
      {queue.length > 0 && <Btn t={t} ghost label="Sync now" onPress={() => sync(queue)} />}
      {note ? <Text style={{ color: t.text }}>{note}</Text> : null}
    </View>
  );
}
