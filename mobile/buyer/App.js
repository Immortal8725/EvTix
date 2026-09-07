import { useEffect, useState } from "react";
import { SafeAreaView, ScrollView, Text, TextInput, Pressable, StyleSheet, View } from "react-native";
import * as Location from "expo-location";
import * as Notifications from "expo-notifications";

const API = process.env.EXPO_PUBLIC_API_URL || "http://127.0.0.1:18080";
const ORBIT = { lat: -26.1928, lng: 28.0337 };

Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowAlert: true, shouldPlaySound: true, shouldSetBadge: false }),
});

async function api(path, { token, method = "GET", body } = {}) {
  const res = await fetch(`${API}${path}`, {
    method,
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
  return data;
}

function haversineKm(a, b) {
  const toRad = (d) => (d * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const s =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
}

export default function App() {
  const [phone, setPhone] = useState("0822222222");
  const [otp, setOtp] = useState("123456");
  const [token, setToken] = useState("");
  const [events, setEvents] = useState([]);
  const [tickets, setTickets] = useState([]);
  const [stokvels, setStokvels] = useState([]);
  const [msg, setMsg] = useState("Sign in. OTP 123456 in demo.");
  const [near, setNear] = useState("");

  useEffect(() => {
    api("/api/v1/events").then((d) => setEvents(d.events || [])).catch(() => {});
    api("/api/v1/stokvels").then((d) => setStokvels(d.stokvels || d.jobs || [])).catch(() => {});
  }, []);

  useEffect(() => {
    if (!token) return;
    api("/api/v1/tickets/my", { token }).then((d) => setTickets(d.tickets || [])).catch(() => {});
    (async () => {
      await Notifications.requestPermissionsAsync();
      const loc = await Location.requestForegroundPermissionsAsync();
      if (loc.status !== "granted") return;
      Location.watchPositionAsync({ accuracy: Location.Accuracy.Balanced, distanceInterval: 50 }, (p) => {
        const km = haversineKm({ lat: p.coords.latitude, lng: p.coords.longitude }, ORBIT);
        if (km <= 1) {
          setNear("You are " + km.toFixed(2) + " km from The Orbit");
          Notifications.scheduleNotificationAsync({
            content: { title: "EvTix", body: "You're about 1km from The Orbit. Have your QR / wristband ready." },
            trigger: null,
          });
        } else {
          setNear(km.toFixed(1) + " km from The Orbit");
        }
      });
    })();
  }, [token]);

  async function login() {
    await api("/api/v1/auth/otp/request", { method: "POST", body: { phone } });
    const res = await api("/api/v1/auth/otp/verify", { method: "POST", body: { phone, otp } });
    setToken(res.accessToken);
    setMsg("Hi " + (res.user?.name || "there"));
  }

  async function contribute(id) {
    try {
      await api(`/api/v1/stokvels/${id}/contribute`, { token, method: "POST", body: { amount: 200, method: "eft" } });
      setMsg("Stokvel contribution in. Reminder template vula_stokvel_reminder is what Twilio fires next week.");
    } catch (e) {
      setMsg(e.message);
    }
  }

  return (
    <SafeAreaView style={styles.wrap}>
      <ScrollView contentContainerStyle={{ gap: 12, padding: 16 }}>
        <Text style={styles.kicker}>EvTix buyer</Text>
        <Text style={styles.h1}>Tickets in your pocket</Text>
        {!token && (
          <View style={{ gap: 8 }}>
            <TextInput style={styles.input} value={phone} onChangeText={setPhone} />
            <TextInput style={styles.input} value={otp} onChangeText={setOtp} />
            <Pressable style={styles.btn} onPress={() => login().catch((e) => setMsg(e.message))}>
              <Text style={styles.btnText}>Request + verify OTP</Text>
            </Pressable>
          </View>
        )}
        <Text style={styles.hint}>{msg}</Text>
        {!!near && <Text style={styles.gold}>{near}</Text>}
        <Text style={styles.h2}>Tonight</Text>
        {events.map((e) => (
          <View key={e.id} style={styles.card}>
            <Text style={styles.gold}>{e.city} · {e.currency || "ZAR"}</Text>
            <Text style={styles.title}>{e.title}</Text>
          </View>
        ))}
        <Text style={styles.h2}>My tickets</Text>
        {tickets.map((t) => (
          <View key={t.id} style={styles.card}>
            <Text style={styles.title}>{t.event?.title}</Text>
            <Text style={styles.hint}>{t.bookingReference} · {t.nfcUid}</Text>
          </View>
        ))}
        <Text style={styles.h2}>Stokvels</Text>
        {(stokvels || []).map((s) => (
          <Pressable key={s.id} style={styles.card} onPress={() => contribute(s.id)}>
            <Text style={styles.title}>{s.name}</Text>
            <Text style={styles.hint}>Tap to contribute R200</Text>
          </Pressable>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: "#0c0906" },
  kicker: { color: "#e4b93b", letterSpacing: 2, textTransform: "uppercase", fontSize: 12 },
  h1: { color: "#f6efe3", fontSize: 32, fontWeight: "700" },
  h2: { color: "#f6efe3", fontSize: 22, marginTop: 8 },
  input: { borderColor: "#3a2f22", borderWidth: 1, color: "#f6efe3", padding: 12, borderRadius: 12 },
  btn: { backgroundColor: "#e4b93b", padding: 14, borderRadius: 14, alignItems: "center" },
  btnText: { color: "#0c0906", fontWeight: "700" },
  hint: { color: "#cbbba0" },
  gold: { color: "#e4b93b" },
  title: { color: "#f6efe3", fontSize: 18, fontWeight: "600" },
  card: { borderColor: "#3a2f22", borderWidth: 1, padding: 14, borderRadius: 16, gap: 4 },
});
