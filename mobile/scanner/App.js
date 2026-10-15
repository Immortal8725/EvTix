import { useEffect, useMemo, useRef, useState } from "react";
import { Alert, SafeAreaView, ScrollView, Text, TextInput, View } from "react-native";
import { StatusBar } from "expo-status-bar";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { CameraView, useCameraPermissions } from "expo-camera";
import { api, liveUrl, liveWs } from "./src/api";
import { applyRemote, alreadyIn, docId } from "./src/crdt";
import { initNfc, readWristband } from "./src/nfc";
import { canUseTill, meshConfigured, nextMode, ticketIdFromQr, tone, whenLabel } from "./src/logic";
import { modeLabel, palette } from "./src/theme";
import EventPicker from "./src/EventPicker";
import Till from "./src/Till";
import { Btn, Chip, Kicker } from "./src/ui";

const DEVICE = "gate-" + Math.random().toString(36).slice(2, 7);
const MODE_KEY = "azantix.gate.mode";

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
  const ws = useRef(null);
  const lastQr = useRef({ data: "", at: 0 });

  useEffect(() => {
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
      const res = await api("/api/v1/staff/login", { method: "POST", body: { phone, pin, eventId: event.id } });
      const cache = await api(`/api/v1/scan/cache/${event.id}`, { token: res.staffToken });
      const seeded = {};
      for (const tk of cache.tickets || []) {
        if (tk.scanCount > 0) {
          const id = docId(event.id, tk.ticketId);
          seeded[id] = { id, ticketId: tk.ticketId, eventId: event.id, firstScanAt: "1970-01-01T00:00:00Z", scanCount: tk.scanCount, devices: ["server"] };
        }
      }
      setDocs(seeded);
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
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  function signOut() {
    ws.current?.close();
    ws.current = null;
    setSession(null);
    setDocs({});
    setTab("scan");
  }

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

  async function onQr(data) {
    if (!session) return;
    const now = Date.now();
    if (lastQr.current.data === data && now - lastQr.current.at < 3000) return; // camera fires repeatedly
    lastQr.current = { data, at: now };
    const ticketId = ticketIdFromQr(data);
    if (ticketId && alreadyIn(docs, ticketId)) {
      setBanner({ tone: "warn", text: "Already scanned at this venue" });
      return;
    }
    try {
      const r = await api("/api/v1/scan/validate", { token: session.token, method: "POST", body: { qrData: data, gate: session.gate, scanMethod: "qr" } });
      setBanner({ tone: tone(r.severity), text: [r.firstName, r.message].filter(Boolean).join(" · ") });
      if (ticketId && tone(r.severity) === "ok") {
        const doc = { id: docId(session.event.id, ticketId), ticketId, eventId: session.event.id, firstScanAt: new Date().toISOString(), scanCount: 1, devices: [DEVICE] };
        remember(doc);
        broadcast(doc);
      }
    } catch (e) {
      setBanner({ tone: "bad", text: e.message });
    }
  }

  async function tapNfc() {
    try {
      const uid = await readWristband();
      const r = await api("/api/v1/gate/nfc", { token: session.token, method: "POST", body: { nfcUid: uid, gate: session.gate } });
      setBanner({ tone: tone(r.severity), text: [r.firstName, r.message].filter(Boolean).join(" · ") });
    } catch (e) {
      Alert.alert("Wristband", e.message);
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
        {till && (
          <View style={{ flexDirection: "row", gap: 8 }}>
            <Chip t={t} label="Scan" on={tab === "scan"} onPress={() => setTab("scan")} />
            <Chip t={t} label="Door till" on={tab === "till"} onPress={() => setTab("till")} />
          </View>
        )}
        {tab === "till" && till ? (
          <Till t={t} token={session.token} event={session.event} />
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
            </Text>
            {permission?.granted ? (
              <CameraView style={{ height: 260, borderRadius: 16, overflow: "hidden" }} barcodeScannerSettings={{ barcodeTypes: ["qr"] }} onBarcodeScanned={(e) => onQr(e.data)} />
            ) : (
              <Btn t={t} label="Allow camera" onPress={requestPermission} />
            )}
            {nfcReady && <Btn t={t} ghost label="Read wristband" onPress={tapNfc} />}
          </ScrollView>
        )}
        <Btn t={t} ghost label="Sign out" onPress={signOut} />
      </View>
    </SafeAreaView>
  );
}
