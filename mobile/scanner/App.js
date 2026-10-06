import { useEffect, useMemo, useRef, useState } from "react";
import { SafeAreaView, Text, TextInput, View, Pressable, StyleSheet, Alert, Image } from "react-native";
import { CameraView, useCameraPermissions } from "expo-camera";
import { api, liveWs, liveHttp } from "./src/api";
import { applyRemote, alreadyIn, docId } from "./src/crdt";
import { initNfc, readWristband, writeWristband } from "./src/nfc";

const DEVICE = "gate-" + Math.random().toString(36).slice(2, 7);

export default function App() {
  const [phone, setPhone] = useState("");
  const [pin, setPin] = useState("");
  const [eventId, setEventId] = useState("");
  const [token, setToken] = useState("");
  const [result, setResult] = useState("Sign in, then scan QR or tap a wristband.");
  const [docs, setDocs] = useState({});
  const [nfcReady, setNfcReady] = useState(false);
  const [permission, requestPermission] = useCameraPermissions();
  const ws = useRef(null);

  useEffect(() => {
    initNfc().then(setNfcReady).catch(() => setNfcReady(false));
  }, []);

  function remember(doc) {
    setDocs((cur) => applyRemote(cur, doc));
  }

  async function login() {
    const res = await api("/api/v1/staff/login", {
      method: "POST",
      body: { phone, pin, eventId },
    });
    setToken(res.staffToken);
    const cache = await api(`/api/v1/scan/cache/${eventId}`, { token: res.staffToken });
    const seeded = {};
    for (const t of cache.tickets || []) {
      if (t.scanCount > 0) {
        const id = docId(eventId, t.ticketId);
        seeded[id] = {
          id,
          ticketId: t.ticketId,
          eventId,
          firstScanAt: "1970-01-01T00:00:00Z",
          scanCount: t.scanCount,
          devices: ["server"],
        };
      }
    }
    setDocs(seeded);
    const socket = liveWs(eventId);
    ws.current = socket;
    socket.onmessage = (ev) => {
      try {
        const msg = JSON.parse(ev.data);
        if (msg.ticketId) remember({ ...msg, id: docId(msg.eventId, msg.ticketId), firstScanAt: msg.at, scanCount: 1, devices: [msg.deviceId || "peer"] });
      } catch {
        /* ignore */
      }
    };
    setResult("Offline CRDT ready. " + (nfcReady ? "NFC on." : "NFC unavailable in this build."));
  }

  function broadcast(doc) {
    try {
      ws.current?.send(JSON.stringify({ type: "scan", ...doc, deviceId: DEVICE }));
    } catch {
      /* hub down */
    }
    fetch(`${liveHttp()}/signal/${eventId}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ deviceId: DEVICE, doc }),
    }).catch(() => {});
    if (token) {
      api("/api/v1/gate/mesh/push", { token, method: "POST", body: { scans: [doc] } }).catch(() => {});
    }
  }

  async function onQr(data) {
    if (!token) return;
    const parts = data.split(".");
    const ticketId = (parts[1] || "").split("|")[0];
    if (alreadyIn(docs, ticketId)) {
      setResult("YELLOW · already scanned on this mesh");
      return;
    }
    try {
      const r = await api("/api/v1/scan/validate", {
        token,
        method: "POST",
        body: { qrData: data, gate: "Main", scanMethod: "qr" },
      });
      setResult(`${r.severity?.toUpperCase()} · ${r.firstName} · ${r.message}`);
      const doc = {
        id: docId(eventId, ticketId),
        ticketId,
        eventId,
        firstScanAt: new Date().toISOString(),
        scanCount: 1,
        devices: [DEVICE],
      };
      remember(doc);
      broadcast(doc);
    } catch (e) {
      setResult(e.message);
    }
  }

  async function tapNfc() {
    try {
      const uid = await readWristband();
      const r = await api("/api/v1/gate/nfc", { token, method: "POST", body: { nfcUid: uid, gate: "Main" } });
      setResult(`${r.severity?.toUpperCase()} · ${r.firstName || ""} · ${r.message} · ${uid}`);
    } catch (e) {
      Alert.alert("NFC", e.message);
    }
  }

  async function writeDemoBand() {
    try {
      await writeWristband("NFC-VLATHABO1");
      Alert.alert("Wristband", "Wrote NFC-VLATHABO1 onto the tag.");
    } catch (e) {
      Alert.alert("Write failed", e.message);
    }
  }

  const scanned = useMemo(() => Object.keys(docs).length, [docs]);

  if (!token) {
    return (
      <SafeAreaView style={styles.wrap}>
        <Image source={require("./assets/wordmark.png")} style={{ width: 168, height: 26 }} accessibilityLabel="Azantix" />
        <Text style={styles.kicker}>Azantix gate</Text>
        <Text style={styles.h1}>Scanner + mesh</Text>
        <TextInput style={styles.input} value={phone} onChangeText={setPhone} placeholder="Staff phone" />
        <TextInput style={styles.input} value={pin} onChangeText={setPin} placeholder="PIN" />
        <TextInput style={styles.input} value={eventId} onChangeText={setEventId} placeholder="Event UUID" />
        <Pressable style={styles.btn} onPress={() => login().catch((e) => setResult(e.message))}>
          <Text style={styles.btnText}>Sign in</Text>
        </Pressable>
        <Text style={styles.hint}>{result}</Text>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.wrap}>
      <Text style={styles.kicker}>Mesh scans {scanned}</Text>
      <Text style={styles.h1}>{result}</Text>
      {permission?.granted ? (
        <CameraView
          style={styles.cam}
          barcodeScannerSettings={{ barcodeTypes: ["qr"] }}
          onBarcodeScanned={(e) => onQr(e.data)}
        />
      ) : (
        <Pressable style={styles.btn} onPress={requestPermission}>
          <Text style={styles.btnText}>Allow camera</Text>
        </Pressable>
      )}
      <Pressable style={styles.btn} onPress={tapNfc}>
        <Text style={styles.btnText}>Read NTAG216</Text>
      </Pressable>
      <Pressable style={styles.ghost} onPress={writeDemoBand}>
        <Text style={styles.btnText}>Write NFC-VLATHABO1</Text>
      </Pressable>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: "#0B1026", padding: 20, gap: 10 },
  kicker: { color: "#7EB6FF", letterSpacing: 2, textTransform: "uppercase", fontSize: 12 },
  h1: { color: "#FFFFFF", fontSize: 22, fontWeight: "700" },
  input: { borderColor: "#6A7896", borderWidth: 1, color: "#FFFFFF", padding: 12, borderRadius: 12 },
  btn: { backgroundColor: "#1E6BFF", padding: 14, borderRadius: 14, alignItems: "center" },
  ghost: { borderColor: "#7EB6FF", borderWidth: 1, padding: 14, borderRadius: 14, alignItems: "center" },
  btnText: { color: "#FFFFFF", fontWeight: "700" },
  hint: { color: "#C5D0E6" },
  cam: { height: 240, borderRadius: 16, overflow: "hidden" },
});
