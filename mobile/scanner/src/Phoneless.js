import { useState } from "react";
import { Alert, Text, TextInput, View } from "react-native";
import { CameraView } from "expo-camera";
import { api } from "./api";
import { doorCodeProblem, formatDoorCode, guestSearchProblem, ID_BARCODE_TYPES, idFromBarcode, tone } from "./logic";
import { ActionBtn, Btn, Card, Kicker } from "./ui";

/**
 * Guests with no phone: type the SMS or slip code, or find a named guest and check their ID.
 * The server checks every code once, rate-limits typing, and logs each check-in.
 * Scanned IDs are reduced to the 13-digit number on this phone and only a yes/no comes back.
 */
export default function Phoneless({ t, session, onResult }) {
  const [code, setCode] = useState("");
  const [query, setQuery] = useState("");
  const [results, setResults] = useState([]);
  const [note, setNote] = useState("");
  const [scanFor, setScanFor] = useState(null);
  const [typedId, setTypedId] = useState("");
  const [matched, setMatched] = useState({});
  const input = { borderColor: t.line, borderWidth: t.borderWidth, color: t.text, backgroundColor: t.input, padding: 12, borderRadius: 12, fontSize: 18 * t.scale };
  const opts = (body) => ({ token: session.token, method: "POST", body: { ...body, gate: session.gate } });

  async function checkCode() {
    const p = doorCodeProblem(code);
    if (p) { setNote(p); return null; }
    try {
      const r = await api("/api/v1/scan/code", opts({ code }));
      onResult({ tone: tone(r.severity), text: [r.firstName, r.message].filter(Boolean).join(" · ") });
      setCode("");
      setNote("");
      return r;
    } catch (e) {
      setNote(e.message);
      throw e;
    }
  }

  async function search() {
    const p = guestSearchProblem(query);
    if (p) return setNote(p);
    try {
      const r = await api("/api/v1/scan/guest-search", opts({ query }));
      setResults(r.results || []);
      setNote(r.results?.length ? r.hint : "No guest found for this event.");
    } catch (e) {
      setNote(e.message);
    }
  }

  async function matchId(ticketId, idNumber, scanned) {
    if (!idNumber) return setNote("Could not read a valid SA ID number. Try again or type it.");
    try {
      const r = await api("/api/v1/scan/id-match", opts(scanned ? { ticketId, barcode: idNumber } : { ticketId, idNumber }));
      setMatched((m) => ({ ...m, [ticketId]: r.match }));
      setNote(r.message);
    } catch (e) {
      setNote(e.message);
    } finally {
      setScanFor(null);
      setTypedId("");
    }
  }

  async function admit(g) {
    const go = await new Promise((resolve) =>
      Alert.alert("Checked their ID?", `Only let ${g.name} in if the ID name and photo match the person in front of you.`, [
        { text: "Cancel", style: "cancel", onPress: () => resolve(false) },
        { text: "ID matches, let in", onPress: () => resolve(true) },
      ]),
    );
    if (!go) return null;
    try {
      const r = await api("/api/v1/scan/id-checkin", opts({ ticketId: g.ticketId, idSeen: true }));
      onResult({ tone: tone(r.severity), text: [r.firstName, r.message].filter(Boolean).join(" · ") });
      return { ...r, ticketType: r.ticketType || g.ticketType };
    } catch (e) {
      setNote(e.message);
      throw e;
    }
  }

  return (
    <View style={{ gap: 10 }} testID="phoneless">
      <Kicker t={t}>Door code (SMS, slip or wristband)</Kicker>
      <TextInput testID="door-code" style={{ ...input, letterSpacing: 3, fontWeight: "800" }} value={code}
        onChangeText={(v) => setCode(formatDoorCode(v))} placeholder="K7QM-4XTB" placeholderTextColor={t.muted} autoCapitalize="characters" autoCorrect={false} />
      <ActionBtn t={t} label="Check code" run={checkCode} resetKey={code} testID="check-code" />

      <Kicker t={t}>Find a named guest</Kicker>
      <TextInput testID="guest-query" style={input} value={query} onChangeText={setQuery}
        placeholder="Name, last 4 ID digits or phone" placeholderTextColor={t.muted} autoCorrect={false} />
      <Btn t={t} ghost label="Search" onPress={search} testID="guest-search" />
      {!!note && <Text style={{ color: t.muted, fontSize: 15 * t.scale }}>{note}</Text>}
      {results.map((g) => (
        <Card t={t} key={g.ticketId}>
          <Text style={{ color: t.text, fontWeight: "800", fontSize: 18 * t.scale }}>{g.name}</Text>
          <Text style={{ color: t.muted }}>
            {[g.ticketType, g.idLast4 ? `ID ends ${g.idLast4}` : "No ID on file", g.status === "used" ? "already in" : null].filter(Boolean).join(" · ")}
          </Text>
          {matched[g.ticketId] !== undefined && (
            <Text style={{ color: matched[g.ticketId] ? t.ok : t.bad, fontWeight: "800" }}>
              {matched[g.ticketId] ? "ID matches" : "ID does not match"}
            </Text>
          )}
          {scanFor === g.ticketId ? (
            <View style={{ gap: 8 }}>
              <CameraView style={{ height: 200, borderRadius: 12, overflow: "hidden" }} barcodeScannerSettings={{ barcodeTypes: ID_BARCODE_TYPES }}
                onBarcodeScanned={(e) => matchId(g.ticketId, idFromBarcode(e.data), true)} />
              <Text style={{ color: t.muted }}>Smart ID card: scan the barcode on the back. Green ID book: scan the barcode by the photo. Driver's licences cannot be scanned.</Text>
              <TextInput style={input} value={typedId} onChangeText={setTypedId} placeholder="Or type the ID number" placeholderTextColor={t.muted} keyboardType="number-pad" secureTextEntry />
              <Btn t={t} ghost label="Check typed ID" onPress={() => matchId(g.ticketId, typedId.replace(/\D/g, ""), false)} />
            </View>
          ) : (
            g.idLast4 && <Btn t={t} ghost label="Scan ID" onPress={() => setScanFor(g.ticketId)} />
          )}
          {g.status !== "used" && (
            <ActionBtn t={t} label="ID checked, let in" run={() => admit(g)} testID={`admit-${g.ticketId}`}
              onDone={(o) => { if (o.tone === "ok") setTimeout(() => { setResults([]); setQuery(""); }, 3000); }} />
          )}
        </Card>
      ))}
    </View>
  );
}
