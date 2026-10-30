import AsyncStorage from "@react-native-async-storage/async-storage";
import { CameraView, useCameraPermissions } from "expo-camera";
import { useCallback, useEffect, useState } from "react";
import { AppState, ScrollView, Text, TextInput, View } from "react-native";
import { api } from "./api";
import { OFFLINE_CHARGE_LIMIT, OFFLINE_TOTAL_LIMIT, clientRef, isNetworkError, offlineChargeProblem, rand, toCents } from "./logic";
import { readCardUid } from "./nfc";
import { Btn, Card, Kicker } from "./ui";

const QUEUE = (eventId) => `azantix.bar.queue.${eventId}`;

/**
 * Cashless bar till. Charges a linked wristband (NFC chip or its printed QR) through POST /pos/events/{id}/charge.
 * The server checks the gate session, the event and the wallet balance. With no signal, small charges are kept on
 * this phone (R300 each, R1 000 per wristband) and sent with offline=true and a unique reference when the signal returns.
 */
export default function BarTill({ t, token, event, deviceId }) {
  const [tag, setTag] = useState("");
  const [amount, setAmount] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  const [queue, setQueue] = useState([]);
  const [scanning, setScanning] = useState(false);
  const [perm, askPerm] = useCameraPermissions();

  const save = useCallback(async (q) => {
    setQueue(q);
    await AsyncStorage.setItem(QUEUE(event.id), JSON.stringify(q)).catch(() => {});
  }, [event.id]);

  const sync = useCallback(async () => {
    let q = JSON.parse((await AsyncStorage.getItem(QUEUE(event.id)).catch(() => null)) || "[]");
    setQueue(q);
    const left = [];
    const refused = [];
    for (const c of q) {
      try {
        await api(`/api/v1/pos/events/${event.id}/charge`, { token, method: "POST", body: { tagUid: c.tag, amount: (c.cents / 100).toFixed(2), clientRef: c.ref, offline: true } });
      } catch (e) {
        if (isNetworkError(e)) left.push(c);
        else refused.push(`${rand(c.cents / 100)}: ${e.message}`);
      }
    }
    await save(left);
    if (refused.length) setMsg({ tone: "bad", text: `Refused on sync (collect payment another way):\n${refused.join("\n")}` });
    else if (q.length && !left.length) setMsg({ tone: "ok", text: `Synced ${q.length} offline charge${q.length === 1 ? "" : "s"}` });
  }, [event.id, token, save]);

  useEffect(() => {
    sync();
    const timer = setInterval(sync, 30000);
    const sub = AppState.addEventListener("change", (s) => s === "active" && sync());
    return () => {
      clearInterval(timer);
      sub.remove();
    };
  }, [sync]);

  async function tapNfc() {
    try {
      setMsg({ tone: "info", text: "Hold the wristband to the back of the phone…" });
      const uid = await readCardUid();
      if (!uid) throw new Error("No chip found");
      setTag(uid);
      setMsg(null);
    } catch (e) {
      setMsg({ tone: "bad", text: `Wristband: ${e.message}` });
    }
  }

  async function charge() {
    const cents = toCents(amount);
    if (!tag) return setMsg({ tone: "bad", text: "Tap or scan a wristband first" });
    if (!(cents > 0)) return setMsg({ tone: "bad", text: "Enter an amount, e.g. 45.50" });
    const ref = clientRef(deviceId);
    setBusy(true);
    try {
      const r = await api(`/api/v1/pos/events/${event.id}/charge`, { token, method: "POST", body: { tagUid: tag, amount: (cents / 100).toFixed(2), clientRef: ref, offline: false } });
      setMsg({ tone: "ok", text: `Paid ${rand(cents / 100)} · balance ${rand(Number(r.balanceCents || 0) / 100)}` });
      setTag("");
      setAmount("");
    } catch (e) {
      if (!isNetworkError(e)) {
        setMsg({ tone: "bad", text: e.message });
      } else {
        const problem = offlineChargeProblem(tag, cents, queue);
        if (problem) setMsg({ tone: "bad", text: `No signal. ${problem}` });
        else {
          await save([...queue, { tag, cents, ref, at: Date.now() }]);
          setMsg({ tone: "warn", text: `No signal. ${rand(cents / 100)} saved on this phone and will sync automatically.` });
          setTag("");
          setAmount("");
        }
      }
    } finally {
      setBusy(false);
    }
  }

  const input = { borderColor: t.line, borderWidth: t.borderWidth, color: t.text, backgroundColor: t.input, padding: 12, borderRadius: 12, fontSize: 18 * t.scale };
  const bg = { ok: t.ok, warn: t.warn, bad: t.bad, info: t.card };
  const queuedTotal = queue.reduce((s, q) => s + q.cents, 0);

  return (
    <ScrollView contentContainerStyle={{ gap: 12, paddingBottom: 40 }}>
      <Kicker t={t}>Bar till · {event?.title}</Kicker>
      <Text style={{ color: t.muted, fontSize: 13 * t.scale }}>
        Charge a guest&apos;s cashless wristband. Offline limits: R{OFFLINE_CHARGE_LIMIT} a charge, R{OFFLINE_TOTAL_LIMIT} a wristband until the till syncs.
      </Text>
      {scanning ? (
        <View style={{ height: 260, borderRadius: 16, overflow: "hidden" }}>
          <CameraView style={{ flex: 1 }} barcodeScannerSettings={{ barcodeTypes: ["qr"] }} onBarcodeScanned={(e) => { setTag(String(e.data || "").trim()); setScanning(false); }} />
        </View>
      ) : null}
      <View style={{ flexDirection: "row", gap: 10 }}>
        <View style={{ flex: 1 }}><Btn t={t} label="Tap wristband" onPress={tapNfc} testID="bar-nfc" /></View>
        <View style={{ flex: 1 }}>
          <Btn t={t} ghost label={scanning ? "Close camera" : "Scan QR"} onPress={async () => { if (!perm?.granted) await askPerm(); setScanning(!scanning); }} testID="bar-qr" />
        </View>
      </View>
      <Text style={{ color: tag ? t.text : t.muted, fontSize: 15 * t.scale }}>{tag ? `Wristband ready (…${tag.slice(-4)})` : "No wristband yet"}</Text>
      <TextInput value={amount} onChangeText={setAmount} placeholder="Amount in rand, e.g. 45.50" placeholderTextColor={t.muted} keyboardType="decimal-pad" style={input} />
      <Btn t={t} label={busy ? "Charging…" : `Charge ${amount ? rand(toCents(amount) / 100 || 0) : ""}`} disabled={busy} onPress={charge} testID="bar-charge" />
      {msg && (
        <View accessibilityLiveRegion="assertive" style={{ backgroundColor: bg[msg.tone], borderRadius: 16, padding: 14 }}>
          <Text style={{ color: msg.tone === "info" ? t.text : "#fff", fontWeight: "700", fontSize: 16 * t.scale }}>{msg.text}</Text>
        </View>
      )}
      <Card t={t}>
        <Text style={{ color: t.text, fontWeight: "700" }}>
          {queue.length ? `${queue.length} offline charge${queue.length === 1 ? "" : "s"} waiting · ${rand(queuedTotal / 100)}` : "All charges synced"}
        </Text>
        {!!queue.length && <Btn t={t} ghost label="Sync now" onPress={sync} />}
      </Card>
    </ScrollView>
  );
}
