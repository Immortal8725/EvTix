import { useState } from "react";
import { Text, TextInput, View } from "react-native";
import { api } from "./api";
import { tone } from "./logic";
import { Btn, Card, Kicker } from "./ui";

/**
 * Lost phone: crew hold the person's ID card, type the number from the card, and the person says their backup code.
 * The server admits like a ticket scan (register method "ID + code"). Online only; 5 wrong codes lock for 15 minutes.
 */
export default function LostPhone({ t, session, onResult }) {
  const [kind, setKind] = useState("sa_id");
  const [number, setNumber] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const input = { borderColor: t.line, borderWidth: t.borderWidth, color: t.text, backgroundColor: t.input, padding: 12, borderRadius: 12, fontSize: 18 * t.scale };

  async function check() {
    if (busy) return;
    setBusy(true);
    try {
      const r = await api("/api/v1/gate/attendance/id-entry", { token: session.token, method: "POST", body: { kind, number, code } });
      onResult({ tone: tone(r.severity), text: [r.firstName, r.message].filter(Boolean).join(" · ") });
      if (r.admitted) { setNumber(""); setCode(""); }
    } catch (e) {
      onResult({ tone: "bad", text: e.message });
    } finally {
      setCode(""); // never leave a spoken code on screen
      setBusy(false);
    }
  }

  return (
    <Card t={t}>
      <Kicker t={t}>Lost phone: ID + code</Kicker>
      <Text style={{ color: t.muted }}>Hold their ID card. Check the photo is them, type the number from the card, then ask them to say their backup code.</Text>
      <View style={{ flexDirection: "row", gap: 8 }}>
        <Btn t={t} ghost={kind !== "sa_id"} label="SA ID" onPress={() => setKind("sa_id")} />
        <Btn t={t} ghost={kind !== "passport"} label="Passport" onPress={() => setKind("passport")} />
      </View>
      <TextInput style={input} value={number} onChangeText={setNumber} placeholder={kind === "sa_id" ? "13-digit ID number" : "Passport number"} placeholderTextColor={t.muted} keyboardType={kind === "sa_id" ? "number-pad" : "default"} autoCapitalize="characters" autoCorrect={false} />
      <TextInput style={input} value={code} onChangeText={setCode} placeholder="Backup code (6 characters)" placeholderTextColor={t.muted} autoCapitalize="characters" autoCorrect={false} maxLength={8} secureTextEntry />
      <Btn t={t} label={busy ? "Checking…" : "Check and admit"} onPress={check} />
    </Card>
  );
}
