import { useEffect, useMemo, useRef, useState } from "react";
import { AppState, Pressable, SafeAreaView, ScrollView, Text, TextInput, Vibration, View } from "react-native";
import { StatusBar } from "expo-status-bar";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { CameraView, useCameraPermissions } from "expo-camera";
import { api, wake, liveUrl, liveWs } from "./src/api";
import { applyRemote, alreadyIn, docId } from "./src/crdt";
import { initNfc, readWristband } from "./src/nfc";
import { SYNC_MS, admittedFromCache, canScan, canUseTill, lastUpdatedLabel, vibrationPattern, meshConfigured, nextMode, offlineCheck, reentryLine, ticketIdFromQr, tone, whenLabel } from "./src/logic";
import { modeLabel, palette } from "./src/theme";
import EventPicker from "./src/EventPicker";
import Till from "./src/Till";
import BarTill from "./src/BarTill";
import Phoneless from "./src/Phoneless";
import Register from "./src/Register";
import LostPhone from "./src/LostPhone";
import { ActionBtn, Btn, Chip, Kicker } from "./src/ui";
import * as SecureStore from "expo-secure-store";
import { getRandomBytes } from "expo-crypto";
import { makeCache } from "./src/secureCache";

// Ticket list at rest: AES-256-GCM with a per-event key in the phone's keystore. Wiped on sign-out.
const ticketVault = makeCache({ secure: SecureStore, storage: AsyncStorage, random: (n) => getRandomBytes(n) });

let DEVICE = "gate-" + Math.random().toString(36).slice(2, 7);
const DEVICE_KEY = "azantix.gate.device";
// Keep one id per phone so the organiser's dashboard shows the same Gate phone across restarts.
AsyncStorage.getItem(DEVICE_KEY).then((d) => (d ? (DEVICE = d) : AsyncStorage.setItem(DEVICE_KEY, DEVICE))).catch(() => {});
const APP_VERSION = "1.1.6";
const MODE_KEY = "azantix.gate.mode";
const QUEUE_KEY = (eventId) => `azantix.gate.queue.${eventId}`;

export default function App() {
  const [mode, setMode] = useState("dark");
  const t = palette(mode);
  const [event, setEvent] = useState(null);
  const [phone, setPhone] = useState("");
  const [pin, setPin] = useState("");
  const [session, setSession] = useState(null); // { token, role, gate, event }
  const [tab, setTab] = useState("scan");
  const [banner, setBanner] = useState({ tone: "info", text: "Scan a QR code or tap a wristband." });
  const [docs, setDocs] = useState({});
  const [nfcReady, setNfcReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [permission, requestPermission] = useCameraPermissions();
  const [reentries, setReentries] = useState([]);
  const [offline, setOffline] = useState(false);
  const [queued, setQueued] = useState(0);
  const cacheRef = useRef([]);
  const keyRef = useRef(""); // this event's verification key, for offline signature checks
  const ws = useRef(null);
  const lastQr = useRef({ data: "", at: 0 });
  const scanState = useRef({ busy: false, held: false }); // read in the camera callback, which fires many times a second
  const [held, setHeld] = useState(false); // a result is on screen; the camera waits for "Scan next"
  const [checking, setChecking] = useState(false);
  const [lastSync, setLastSync] = useState(0);
  const [syncing, setSyncing] = useState(false);
  const syncLock = useRef(false);

  useEffect(() => {
    wake();
    initNfc().then(setNfcReady).catch(() => setNfcReady(false));
    AsyncStorage.getItem(MODE_KEY).then((m) => m && setMode(m)).catch(() => {});
  }, []);

  useEffect(() => () => ws.current?.close(), []);

  function cycleMode() {
    const m = nextMode(mode);
    setMode(m);
    AsyncStorage.setItem(MODE_KEY, m).catch(() => {});
  }

  function remember(doc) {
    setDocs((cur) => applyRemote(cur, doc));
  }

  async function signIn() {
    if (!event) return setError("Choose your event first");
    setBusy(true);
    setError("");
    try {
      const waitMsg = () => setError("Server is waking up, still trying…");
      const res = await api("/api/v1/staff/login", { method: "POST", body: { phone, pin, eventId: event.id }, retries: 4, onWait: waitMsg });
      setError("");
      let cache;
      try {
        cache = await api(`/api/v1/scan/cache/${event.id}`, { token: res.staffToken, retries: 4, onWait: waitMsg });
        ticketVault.save(event.id, cache.tickets || [], cache.eventKey || "").catch(() => {});
      } catch (e) {
        // Signed in but the list didn't come through: use this phone's encrypted copy if it has one.
        cache = await ticketVault.load(event.id);
        if (!cache) throw e;
      }
      const seeded = {};
      for (const tk of cache.tickets || []) {
        if (tk.scanCount > 0) {
          const id = docId(event.id, tk.ticketId);
          seeded[id] = { id, ticketId: tk.ticketId, eventId: event.id, firstScanAt: "1970-01-01T00:00:00Z", scanCount: tk.scanCount, devices: ["server"] };
        }
      }
      setDocs(seeded);
      cacheRef.current = cache.tickets || [];
      keyRef.current = cache.eventKey || "";
      setLastSync(Date.now());
      if (meshConfigured(liveUrl())) {
        const socket = liveWs(event.id);
        ws.current = socket;
        socket.onmessage = (ev) => {
          try {
            const msg = JSON.parse(ev.data);
            if (msg.ticketId) remember({ ...msg, id: docId(msg.eventId, msg.ticketId), firstScanAt: msg.at, scanCount: 1, devices: [msg.deviceId || "peer"] });
          } catch {
            /* ignore */
          }
        };
      }
      setPin("");
      setSession({ token: res.staffToken, role: res.role, gate: res.gate || "Main", event: res.event || event });
      setBanner({ tone: "info", text: `Ready at gate ${res.gate || "Main"}. ${nfcReady ? "NFC on." : "NFC not available on this phone."}` });
    } catch (e) {
      setError(e.message === "Staff login failed" || e.message === "Wrong PIN" ? "Sign-in failed. Check the phone number and PIN, and that you picked the event you were assigned to." : e.message);
    } finally {
      setBusy(false);
    }
  }

  async function signOut() {
    await syncNow();
    ws.current?.close();
    ws.current = null;
    if (session) await ticketVault.wipe(session.event.id);
    cacheRef.current = [];
    keyRef.current = "";
    setSession(null);
    setDocs({});
    setTab("scan");
  }

  async function readQueue(eventId) {
    try {
      return JSON.parse((await AsyncStorage.getItem(QUEUE_KEY(eventId))) || "[]");
    } catch {
      return [];
    }
  }

  async function queueScan(eventId, item) {
    const q = await readQueue(eventId);
    q.push(item);
    await AsyncStorage.setItem(QUEUE_KEY(eventId), JSON.stringify(q));
    setQueued(q.length);
  }

  /** Send offline admits (first admit wins on the server), then pull what every other gate has let in. */
  // Tells the organiser's live door view this phone is online, when it last synced and what is still queued.
  function heartbeat(s, synced, queuedNow) {
    api("/api/v1/scan/heartbeat", { token: s.token, method: "POST", body: { deviceId: DEVICE, synced, queued: queuedNow, appVersion: APP_VERSION } }).catch(() => {});
  }

  async function syncNow(s = session) {
    if (!s || syncLock.current) return;
    syncLock.current = true;
    setSyncing(true);
    const q = await readQueue(s.event.id);
    try {
      if (q.length) {
        const r = await api("/api/v1/scan/sync", { token: s.token, method: "POST", body: { scans: q } });
        await AsyncStorage.setItem(QUEUE_KEY(s.event.id), "[]");
        setQueued(0);
        if (r.reentries?.length) {
          setReentries((cur) => [...r.reentries, ...cur].slice(0, 50));
          setBanner({ tone: "warn", text: `Re-entry alert: ${r.reentries.length} ticket${r.reentries.length > 1 ? "s" : ""} let in at two gates` });
        }
      }
      const cache = await api(`/api/v1/scan/cache/${s.event.id}`, { token: s.token });
      cacheRef.current = cache.tickets || [];
      keyRef.current = cache.eventKey || keyRef.current;
      ticketVault.save(s.event.id, cacheRef.current, keyRef.current).catch(() => {});
      for (const id of admittedFromCache(cacheRef.current)) {
        remember({ id: docId(s.event.id, id), ticketId: id, eventId: s.event.id, firstScanAt: "1970-01-01T00:00:00Z", scanCount: 1, devices: ["server"] });
      }
      setLastSync(Date.now());
      setOffline(false);
      heartbeat(s, true, 0);
    } catch (e) {
      if (e.offline) setOffline(true);
      else heartbeat(s, false, q.length);
    } finally {
      syncLock.current = false;
      setSyncing(false);
    }
  }

  useEffect(() => {
    if (!session) return undefined;
    readQueue(session.event.id).then((q) => setQueued(q.length));
    const timer = setInterval(() => syncNow(session), SYNC_MS);
    // Coming back to the app (screen on, switched back) pulls tickets the organiser added meanwhile.
    const sub = AppState.addEventListener("change", (st) => st === "active" && syncNow(session));
    return () => {
      clearInterval(timer);
      sub.remove();
    };
  }, [session]);

  function broadcast(doc) {
    if (ws.current) {
      try {
        ws.current.send(JSON.stringify({ type: "scan", ...doc, deviceId: DEVICE }));
      } catch {
        /* hub down */
      }
    }
    api("/api/v1/gate/mesh/push", { token: session.token, method: "POST", body: { scans: [doc] } }).catch(() => {});
  }

  function show(b) {
    setBanner(b);
    try {
      Vibration.vibrate(vibrationPattern(b.tone === "info" ? "warn" : b.tone));
    } catch {
      /* no vibrator */
    }
  }

  function scanNext() {
    scanState.current = { busy: false, held: false };
    lastQr.current = { data: "", at: 0 };
    setHeld(false);
    setBanner({ tone: "info", text: "Ready. Scan the next ticket." });
  }

  async function onQr(data) {
    if (!session || !canScan(scanState.current)) return;
    const now = Date.now();
    if (lastQr.current.data === data && now - lastQr.current.at < 3000) return; // same code straight after "Scan next"
    lastQr.current = { data, at: now };
    scanState.current = { busy: true, held: false };
    setChecking(true);
    setBanner({ tone: "info", text: "Checking…" });
    try {
      await checkQr(data);
    } finally {
      scanState.current = { busy: false, held: true };
      setChecking(false);
      setHeld(true);
    }
  }

  async function checkQr(data) {
    const ticketId = ticketIdFromQr(data);
    if (ticketId && alreadyIn(docs, ticketId)) {
      show({ tone: "warn", text: "Already scanned at this venue" });
      return;
    }
    try {
      const r = await api("/api/v1/scan/validate", { token: session.token, method: "POST", body: { qrData: data, gate: session.gate, scanMethod: "qr" } });
      show({ tone: tone(r.severity), text: [r.firstName, r.message].filter(Boolean).join(" · ") });
      if (ticketId && tone(r.severity) === "ok") {
        const doc = { id: docId(session.event.id, ticketId), ticketId, eventId: session.event.id, firstScanAt: new Date().toISOString(), scanCount: 1, devices: [DEVICE] };
        remember(doc);
        broadcast(doc);
      }
      setOffline(false);
    } catch (e) {
      if (!e.offline) return show({ tone: "bad", text: e.message });
      setOffline(true);
      const admitted = new Set(Object.values(docs).filter((d) => d.scanCount > 0).map((d) => d.ticketId));
      const r = offlineCheck(cacheRef.current, data, admitted, Date.now(), keyRef.current);
      if (r.unknown) {
        // Maybe a ticket added after our last download, or the server is just waking: ask the server again before answering.
        setBanner({ tone: "info", text: "Not on this phone's list, asking the server…" });
        try {
          const v = await api("/api/v1/scan/validate", { token: session.token, method: "POST", body: { qrData: data, gate: session.gate, scanMethod: "qr" }, retries: 2 });
          setOffline(false);
          show({ tone: tone(v.severity), text: [v.firstName, v.message].filter(Boolean).join(" · ") });
          if (r.ticketId && tone(v.severity) === "ok") {
            const doc = { id: docId(session.event.id, r.ticketId), ticketId: r.ticketId, eventId: session.event.id, firstScanAt: new Date().toISOString(), scanCount: 1, devices: [DEVICE] };
            remember(doc);
            broadcast(doc);
          }
          syncNow();
          return;
        } catch (e2) {
          if (!e2.offline) return show({ tone: "bad", text: e2.message });
        }
      }
      show({ tone: r.tone, text: [r.firstName, r.message].filter(Boolean).join(" · ") });
      if (r.ok) {
        const at = new Date().toISOString();
        const doc = { id: docId(session.event.id, r.ticketId), ticketId: r.ticketId, eventId: session.event.id, firstScanAt: at, scanCount: 1, devices: [DEVICE] };
        remember(doc);
        broadcast(doc);
        await queueScan(session.event.id, { ticketId: r.ticketId, scannedAt: at, gate: session.gate, deviceId: DEVICE });
      }
    }
  }

  async function tapNfc() {
    try {
      const uid = await readWristband();
      const r = await api("/api/v1/gate/nfc", { token: session.token, method: "POST", body: { nfcUid: uid, gate: session.gate } });
      setBanner({ tone: tone(r.severity), text: [r.firstName, r.message].filter(Boolean).join(" · ") });
      return r;
    } catch (e) {
      setBanner({ tone: "bad", text: `Wristband: ${e.message}` });
      throw e;
    }
  }

  const scanned = useMemo(() => Object.keys(docs).length, [docs]);
  const till = session && canUseTill(session.role);
  const input = { borderColor: t.line, borderWidth: t.borderWidth, color: t.text, backgroundColor: t.input, padding: 12, borderRadius: 12, fontSize: 16 * t.scale };
  const header = (
    <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
      <Kicker t={t}>Azantix gate</Kicker>
      <Chip t={t} label={`${modeLabel(mode)} mode`} onPress={cycleMode} />
    </View>
  );

  if (!session) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: t.bg }}>
        <StatusBar style={mode === "dark" ? "light" : "dark"} />
        <View style={{ flex: 1, padding: 20, gap: 10 }}>
          {header}
          <Text style={{ color: t.text, fontSize: 26 * t.scale, fontWeight: "800" }}>Which event are you working?</Text>
          {event ? (
            <View style={{ gap: 10 }}>
              <View style={{ borderColor: t.accent, borderWidth: t.borderWidth + 1, borderRadius: 14, padding: 12, backgroundColor: t.card }}>
                <Text style={{ color: t.text, fontWeight: "800", fontSize: 17 * t.scale }}>{event.title}</Text>
                <Text style={{ color: t.muted }}>{[whenLabel(event.startDateTime), event.venueName].filter(Boolean).join(" · ")}</Text>
              </View>
              <Btn t={t} ghost label="Change event" onPress={() => setEvent(null)} />
              <TextInput style={input} value={phone} onChangeText={setPhone} placeholder="Your phone number" placeholderTextColor={t.muted} keyboardType="phone-pad" autoComplete="tel" />
              <TextInput style={input} value={pin} onChangeText={setPin} placeholder="PIN from the organiser" placeholderTextColor={t.muted} keyboardType="number-pad" secureTextEntry />
              <Btn t={t} label={busy ? "Signing in…" : "Sign in"} disabled={busy} onPress={signIn} testID="sign-in" />
              {!!error && <Text style={{ color: t.bad, fontSize: 15 * t.scale }}>{error}</Text>}
            </View>
          ) : (
            <EventPicker t={t} selected={event} onPick={setEvent} />
          )}
        </View>
      </SafeAreaView>
    );
  }

  const bannerBg = { ok: t.ok, warn: t.warn, bad: t.bad, info: t.card }[banner.tone];
  const bannerText = banner.tone === "info" ? t.text : t.onTone;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: t.bg }}>
      <StatusBar style={mode === "dark" ? "light" : "dark"} />
      <View style={{ padding: 16, gap: 10, flex: 1 }}>
        {header}
        <Text style={{ color: t.text, fontWeight: "700", fontSize: 15 * t.scale }} numberOfLines={1}>
          {session.event.title} · gate {session.gate} · {session.role}
        </Text>
        <View style={{ flexDirection: "row", gap: 8 }}>
          <Chip t={t} label="Scan" on={tab === "scan"} onPress={() => setTab("scan")} />
          <Chip t={t} label="No phone" on={tab === "nophone"} onPress={() => setTab("nophone")} />
          {session.event.attendanceRegister && <Chip t={t} label="Register" on={tab === "register"} onPress={() => setTab("register")} />}
          {till && <Chip t={t} label="Box office" on={tab === "till"} onPress={() => setTab("till")} />}
          <Chip t={t} label="Bar" on={tab === "bar"} onPress={() => setTab("bar")} />
        </View>
        {tab === "till" && till ? (
          <Till t={t} token={session.token} event={session.event} />
        ) : tab === "bar" ? (
          <BarTill t={t} token={session.token} event={session.event} deviceId={DEVICE} />
        ) : tab === "register" ? (
          <ScrollView contentContainerStyle={{ gap: 10 }}>
            <View accessibilityLiveRegion="assertive" style={{ backgroundColor: { ok: t.ok, warn: t.warn, bad: t.bad, info: t.card }[banner.tone], borderRadius: 16, padding: 14 }}>
              <Text style={{ color: banner.tone === "info" ? t.text : t.onTone, fontSize: 20 * t.scale, fontWeight: "800" }}>{banner.text}</Text>
            </View>
            <Register t={t} session={session} nfcReady={nfcReady} onResult={setBanner} />
          </ScrollView>
        ) : tab === "nophone" ? (
          <ScrollView contentContainerStyle={{ gap: 10 }}>
            <View accessibilityLiveRegion="assertive" style={{ backgroundColor: { ok: t.ok, warn: t.warn, bad: t.bad, info: t.card }[banner.tone], borderRadius: 16, padding: 14 }}>
              <Text style={{ color: banner.tone === "info" ? t.text : t.onTone, fontSize: 20 * t.scale, fontWeight: "800" }}>{banner.text}</Text>
            </View>
            <LostPhone t={t} session={session} onResult={setBanner} />
            <Phoneless t={t} session={session} onResult={setBanner} />
          </ScrollView>
        ) : (
          <ScrollView contentContainerStyle={{ gap: 10 }}>
            <View
              accessibilityLiveRegion="assertive"
              style={{ backgroundColor: bannerBg, borderColor: t.line, borderWidth: t.borderWidth, borderRadius: 16, padding: 18, minHeight: 90, justifyContent: "center" }}
            >
              <Text style={{ color: bannerText, fontSize: 24 * t.scale, fontWeight: "800" }}>{banner.text}</Text>
            </View>
            <Text style={{ color: t.muted }}>
              {scanned} scanned on this phone{meshConfigured(liveUrl()) ? " and venue mesh" : ""}
              {offline ? ` · offline, ${queued} waiting to sync` : queued ? ` · ${queued} waiting to sync` : ""}
            </Text>
            {reentries.length > 0 && (
              <View testID="reentry-alerts" style={{ borderColor: t.warn, borderWidth: t.borderWidth + 1, borderRadius: 14, padding: 12, gap: 6, backgroundColor: t.card }}>
                <Text style={{ color: t.warn, fontWeight: "800", fontSize: 17 * t.scale }}>Re-entry alerts ({reentries.length})</Text>
                <Text style={{ color: t.muted }}>The first gate's admit counts. Check these guests and their wristbands.</Text>
                {reentries.map((r, i) => (
                  <Text key={`${r.ticketId}-${i}`} style={{ color: t.text, fontSize: 15 * t.scale }}>
                    {reentryLine(r)}
                  </Text>
                ))}
                <Btn t={t} ghost label="Clear alerts" onPress={() => setReentries([])} />
              </View>
            )}
            {held && <ActionBtnNext t={t} tone={banner.tone} onPress={scanNext} />}
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
              <Text testID="last-updated" style={{ color: t.muted, flex: 1 }}>
                {offline ? "● Offline · " : "● Online · "}{lastUpdatedLabel(lastSync)}
              </Text>
              <Chip t={t} label={syncing ? "Updating…" : "Update tickets"} onPress={() => syncNow()} />
            </View>
            {permission?.granted ? (
              <View>
                <CameraView
                  style={{ height: 260, borderRadius: 16, overflow: "hidden", opacity: held ? 0.35 : 1 }}
                  barcodeScannerSettings={{ barcodeTypes: ["qr"] }}
                  onBarcodeScanned={held || checking ? undefined : (e) => onQr(e.data)}
                />
                {held && (
                  <Text style={{ position: "absolute", top: 110, left: 0, right: 0, textAlign: "center", color: "#fff", fontWeight: "800", fontSize: 18 * t.scale }}>
                    Paused. Tap Scan next.
                  </Text>
                )}
              </View>
            ) : (
              <Btn t={t} label="Allow camera" onPress={requestPermission} />
            )}
            {nfcReady && <ActionBtn t={t} label="Read wristband" run={tapNfc} testID="read-wristband" />}
          </ScrollView>
        )}
        <Btn t={t} ghost label="Sign out" onPress={signOut} />
      </View>
    </SafeAreaView>
  );
}

/** The big button that clears the result and lets the camera read the next ticket. */
function ActionBtnNext({ t, tone: tn, onPress }) {
  return (
    <Pressable
      testID="scan-next"
      accessibilityRole="button"
      accessibilityLabel="Scan next ticket"
      onPress={onPress}
      style={({ pressed }) => ({
        backgroundColor: t.action || t.accent,
        borderColor: { ok: t.ok, warn: t.warn, bad: t.bad }[tn] || t.line,
        borderWidth: 4,
        borderRadius: 18,
        paddingVertical: 22 * t.scale,
        alignItems: "center",
        transform: [{ scale: pressed ? 0.97 : 1 }],
      })}
    >
      <Text style={{ color: t.onAction || t.onAccent, fontWeight: "900", fontSize: 24 * t.scale }}>Scan next ▶</Text>
    </Pressable>
  );
}
