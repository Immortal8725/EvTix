import { useEffect, useState } from "react";
import { Alert, Linking, ScrollView, Text, TextInput, View } from "react-native";
import { api } from "./api";
import { rand, tillProblem, tillTotal } from "./logic";
import { Btn, Card, Chip, Kicker } from "./ui";

const WEB = process.env.EXPO_PUBLIC_WEB_URL || "https://azantix.co.za";

/**
 * Door till for supervisors. Cash is recorded in the door audit and is never an online payment;
 * card opens the normal online checkout and stays unpaid until the provider confirms it.
 * The API checks the gate role, the event and stock on every sale.
 */
export default function Till({ t, token, event }) {
  const types = (event?.ticketTypes || []).filter((x) => x.active !== false && x.soldOut !== true);
  const [typeId, setTypeId] = useState(types[0]?.id || "");
  const [qty, setQty] = useState("1");
  const [buyer, setBuyer] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const [last, setLast] = useState(null);
  const [audit, setAudit] = useState([]);

  const type = types.find((x) => x.id === typeId);
  const total = tillTotal(type?.price, qty);

  async function loadAudit() {
    try {
      const d = await api(`/api/v1/door/audit?eventId=${event.id}`, { token });
      setAudit(d.entries || []);
    } catch (e) {
      setNote(e.message);
    }
  }

  useEffect(() => {
    loadAudit();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [event?.id]);

  async function sell(tender) {
    const problem = tillProblem({ ticketTypeId: typeId, quantity: Number(qty), tender, buyerName: buyer });
    if (problem) return setNote(problem);
    const go = await new Promise((resolve) =>
      Alert.alert(
        tender === "cash" ? `Take ${rand(total)} cash?` : `Card payment of ${rand(total)}`,
        tender === "cash"
          ? `${qty} × ${type?.name} for ${buyer.trim()}. Cash is recorded in the door audit.`
          : "Opens the secure online checkout. Tickets stay unpaid until the card is approved.",
        [
          { text: "Cancel", style: "cancel", onPress: () => resolve(false) },
          { text: tender === "cash" ? "Cash received" : "Open checkout", onPress: () => resolve(true) },
        ],
      ),
    );
    if (!go) return;
    setBusy(true);
    setNote("");
    try {
      const r = await api("/api/v1/door/sales", {
        token,
        method: "POST",
        body: { eventId: event.id, ticketTypeId: typeId, quantity: Number(qty), tender, buyerName: buyer.trim() },
      });
      setLast(r);
      if (tender === "card" && r.checkoutPath) {
        await Linking.openURL(r.checkoutPath.startsWith("http") ? r.checkoutPath : `${WEB}${r.checkoutPath}`);
      }
      setBuyer("");
      setQty("1");
      await loadAudit();
    } catch (e) {
      setNote(e.message);
    } finally {
      setBusy(false);
    }
  }

  const cashTotal = audit.filter((a) => a.tender === "cash" && a.action === "cash_recorded").reduce((s, a) => s + Number(a.amount || 0), 0);
  const input = { borderColor: t.line, borderWidth: t.borderWidth, color: t.text, backgroundColor: t.input, padding: 12, borderRadius: 12, fontSize: 16 * t.scale };

  return (
    <ScrollView contentContainerStyle={{ gap: 12, paddingBottom: 40 }}>
      <Kicker t={t}>Door till · {event?.title}</Kicker>
      <Text style={{ color: t.muted, fontSize: 13 * t.scale }}>Cash is written to the door audit, separate from online payments.</Text>
      {!types.length && <Text style={{ color: t.bad }}>No ticket types on sale for this event.</Text>}
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {types.map((x) => (
          <Chip key={x.id} t={t} on={x.id === typeId} onPress={() => setTypeId(x.id)} label={`${x.name} · ${rand(x.price)}`} />
        ))}
      </View>
      <View style={{ flexDirection: "row", gap: 8, alignItems: "center" }}>
        <Btn t={t} ghost label="−" onPress={() => setQty(String(Math.max(1, Number(qty) - 1)))} />
        <Text style={{ color: t.text, fontSize: 28 * t.scale, fontWeight: "800", minWidth: 40, textAlign: "center" }} accessibilityLabel={`Quantity ${qty}`}>
          {qty}
        </Text>
        <Btn t={t} ghost label="+" onPress={() => setQty(String(Math.min(10, Number(qty) + 1)))} />
        <Text style={{ color: t.text, fontSize: 22 * t.scale, fontWeight: "800", marginLeft: "auto" }}>{rand(total)}</Text>
      </View>
      <TextInput value={buyer} onChangeText={setBuyer} placeholder="Guest name for the slip" placeholderTextColor={t.muted} style={input} />
      {!!note && <Text style={{ color: t.bad, fontSize: 14 * t.scale }}>{note}</Text>}
      <View style={{ flexDirection: "row", gap: 10 }}>
        <View style={{ flex: 1 }}>
          <Btn t={t} label={busy ? "Working…" : "Cash"} disabled={busy || !types.length} onPress={() => sell("cash")} testID="till-cash" />
        </View>
        <View style={{ flex: 1 }}>
          <Btn t={t} ghost label="Card" disabled={busy || !types.length} onPress={() => sell("card")} testID="till-card" />
        </View>
      </View>
      {last?.cashRecorded && (
        <Card t={t}>
          <Text style={{ color: t.ok, fontWeight: "800", fontSize: 16 * t.scale }}>Cash recorded · {rand(last.amount)}</Text>
          <Text style={{ color: t.text }}>{last.buyerName}</Text>
          {(last.tickets || []).map((s) => (
            <Text key={s.bookingReference} style={{ color: t.text, fontSize: 18 * t.scale, fontWeight: "700", letterSpacing: 1 }}>
              {s.bookingReference}
              {s.seatLabel ? ` · ${s.seatLabel}` : ""}
              {s.doorCode ? `\nSlip / wristband code: ${s.doorCode}` : ""}
            </Text>
          ))}
          <Text style={{ color: t.muted, fontSize: 12 * t.scale }}>Give the guest the reference; their ticket opens on azantix.co.za/tickets.</Text>
        </Card>
      )}
      <Card t={t}>
        <Kicker t={t}>Door audit</Kicker>
        <Text style={{ color: t.text, fontWeight: "700" }}>Cash taken on this event: {rand(cashTotal)}</Text>
        {audit.slice(0, 8).map((a) => (
          <Text key={a.id} style={{ color: t.muted, fontSize: 13 * t.scale }}>
            {a.action.replace(/_/g, " ")}
            {a.tender ? ` · ${a.tender}` : ""}
            {a.amount != null ? ` · ${rand(a.amount)}` : ""}
          </Text>
        ))}
        {!audit.length && <Text style={{ color: t.muted }}>No door sales yet.</Text>}
      </Card>
    </ScrollView>
  );
}
