import { useEffect, useState } from "react";
import { SafeAreaView, ScrollView, Text, TextInput, Pressable, StyleSheet, View, Image, Share, Linking } from "react-native";

const API = process.env.EXPO_PUBLIC_API_URL || "http://127.0.0.1:18080";
// Public site. Override with EXPO_PUBLIC_SITE_URL. Must match the host in app.json.
const SITE = process.env.EXPO_PUBLIC_SITE_URL || "https://azantix.co.za";
const SITE_HOST = (() => {
  try {
    return new URL(SITE).hostname;
  } catch {
    return "azantix.co.za";
  }
})();
// support@azantix.co.za is a placeholder until the mailbox exists.
const SUPPORT_EMAIL = process.env.EXPO_PUBLIC_SUPPORT_EMAIL || "support@azantix.co.za";
const SUPPORT_IS_PLACEHOLDER = SUPPORT_EMAIL === "support@azantix.co.za";

function eventPage(slug) {
  return `${SITE}/events/${encodeURIComponent(slug)}`;
}

function eventBlurb(event) {
  return `${event.title}\n${eventPage(event.slug)}`;
}

function eventSlugFrom(url) {
  if (!url) return "";
  try {
    const parsed = new URL(url);
    const hostOk = parsed.protocol === "evtix:" || parsed.protocol === "vula:" || parsed.hostname === SITE_HOST;
    if (!hostOk) return "";
    const parts = parsed.pathname.split("/").filter(Boolean);
    if (parsed.protocol === "evtix:" && parsed.hostname === "events" && parts[0]) return decodeURIComponent(parts[0]);
    if (parts[0] === "events" && parts[1]) return decodeURIComponent(parts[1]);
  } catch {
    return "";
  }
  return "";
}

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

export default function App() {
  const [phone, setPhone] = useState("");
  const [otp, setOtp] = useState("");
  const [token, setToken] = useState("");
  const [events, setEvents] = useState([]);
  const [tickets, setTickets] = useState([]);
  const [stokvels, setStokvels] = useState([]);
  const [msg, setMsg] = useState("Sign in with the code sent to your phone.");
  const [step, setStep] = useState("phone");
  const [savedCity, setSavedCity] = useState("");
  const [affiliations, setAffiliations] = useState("");
  const [campus, setCampus] = useState("");
  const [verified, setVerified] = useState(false);
  const [here, setHere] = useState(null);
  const [placeMode, setPlaceMode] = useState("city");
  const [placeNote, setPlaceNote] = useState("Allow location for this visit, or use the city you saved.");
  const [opened, setOpened] = useState("");
  const [pendingInterest, setPendingInterest] = useState("");

  useEffect(() => {
    function take(url) {
      const slug = eventSlugFrom(url);
      if (slug) setOpened(slug);
    }
    Linking.getInitialURL().then(take).catch(() => {});
    const sub = Linking.addEventListener("url", (event) => take(event.url));
    return () => sub.remove();
  }, []);

  useEffect(() => {
    api("/api/v1/events").then((d) => setEvents(d.events || [])).catch(() => {});
    api("/api/v1/stokvels").then((d) => setStokvels(d.stokvels || d.jobs || [])).catch(() => {});
  }, []);

  useEffect(() => {
    if (!token) return;
    api("/api/v1/tickets/my", { token }).then((d) => setTickets(d.tickets || [])).catch(() => {});
    api("/api/v1/users/me", { token })
      .then((me) => {
        setSavedCity((current) => current || me.city || "");
        setAffiliations(me.affiliations || "");
        setCampus(me.campus || "");
        setVerified(!!me.campusVerified);
      })
      .catch(() => {});
  }, [token]);

  function allowHere() {
    const geo = global.navigator && global.navigator.geolocation;
    if (!geo || typeof geo.getCurrentPosition !== "function") {
      setHere(null);
      setPlaceMode("city");
      setPlaceNote("Location stayed off. Showing the city you saved.");
      return;
    }
    geo.getCurrentPosition(
      (pos) => {
        setHere({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        setPlaceMode("here");
        setPlaceNote("Showing events near you for this visit. This position is not saved.");
      },
      () => {
        setHere(null);
        setPlaceMode("city");
        setPlaceNote("Location stayed off. Showing the city you saved.");
      },
      { enableHighAccuracy: false, maximumAge: 0, timeout: 8000 },
    );
  }

  function useSavedCity() {
    setHere(null);
    setPlaceMode("city");
    setPlaceNote(savedCity.trim() ? `Showing ${savedCity.trim()}.` : "Type the city you already saved.");
  }

  async function markInterest(event, accessToken = token) {
    if (!accessToken) {
      setPendingInterest(event.id);
      setMsg("Sign in to save your interest. We ask only after you tap.");
      return;
    }
    try {
      const res = await api(`/api/v1/events/${event.id}/interest`, {
        token: accessToken,
        method: "POST",
        body: { interested: !event.interested },
      });
      setEvents((current) =>
        current.map((item) =>
          item.id === event.id ? { ...item, interestedCount: res.interestedCount, interested: res.interested } : item,
        ),
      );
    } catch (err) {
      setMsg(err.message);
    }
  }

  async function requestCode() {
    await api("/api/v1/auth/otp/request", { method: "POST", body: { phone } });
    setStep("otp");
    setMsg("If this number can take SMS, a code is on the way.");
  }

  async function verify() {
    const res = await api("/api/v1/auth/otp/verify", { method: "POST", body: { phone, otp } });
    setToken(res.accessToken);
    setMsg("Hi " + (res.user?.name || "there"));
    if (pendingInterest) {
      const event = events.find((item) => item.id === pendingInterest);
      setPendingInterest("");
      if (event) await markInterest(event, res.accessToken);
    }
  }

  async function sendWhatsApp(event) {
    const url = `https://wa.me/?text=${encodeURIComponent(eventBlurb(event))}`;
    await Linking.openURL(url);
  }

  async function nativeShare(event) {
    await Share.share({ message: eventBlurb(event) });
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
        <Image source={require("./assets/wordmark.png")} style={{ width: 168, height: 26 }} accessibilityLabel="Azantix" />
        <Text style={styles.kicker}>Access, Elevated.</Text>
        <Text style={styles.hint}>
          {SUPPORT_EMAIL}
          {SUPPORT_IS_PLACEHOLDER ? " · placeholder until the mailbox is live" : ""}
        </Text>
        <Text style={styles.h1}>Tickets in your pocket</Text>
        {!token && (
          <View style={{ gap: 8 }}>
            <TextInput style={styles.input} value={phone} onChangeText={setPhone} placeholder="Mobile number" placeholderTextColor="#9AA8C3" />
            {step === "otp" && (
              <TextInput style={styles.input} value={otp} onChangeText={setOtp} placeholder="One-time code" placeholderTextColor="#9AA8C3" />
            )}
            <Pressable style={styles.btn} onPress={() => (step === "phone" ? requestCode() : verify()).catch((e) => setMsg(e.message))}>
              <Text style={styles.btnText}>{step === "phone" ? "Send code" : "Verify code"}</Text>
            </Pressable>
          </View>
        )}
        <Text style={styles.hint}>{msg}</Text>
        <NearbyMap
          events={events}
          savedCity={savedCity}
          onCity={setSavedCity}
          affiliations={affiliations}
          campus={campus}
          verified={verified}
          here={here}
          placeMode={placeMode}
          placeNote={placeNote}
          opened={opened}
          onOpen={setOpened}
          onAllow={allowHere}
          onCityMode={useSavedCity}
          onInterest={markInterest}
        />
        <Text style={styles.h2}>Tonight</Text>
        {events.map((e) => (
          <View key={e.id} style={styles.card}>
            <Text style={styles.gold}>{e.city} · {e.currency || "ZAR"}{e.interestedCount > 0 ? ` · ${e.interestedCount} interested` : ""}</Text>
            <Text style={styles.title}>{e.title}</Text>
            <Pressable style={styles.whatsapp} onPress={() => sendWhatsApp(e).catch((err) => setMsg(err.message))}>
              <Text style={styles.whatsappText}>Send on WhatsApp</Text>
            </Pressable>
            <Pressable style={styles.ghost} onPress={() => nativeShare(e).catch((err) => setMsg(err.message))}>
              <Text style={styles.ghostText}>Share…</Text>
            </Pressable>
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

const RADIUS_KM = 25;
const ACTIVITIES = ["soccer", "drama", "singing", "dance", "debate", "choir"];
const TILE = 96;
const ZOOM = 13;

function cityCenter(city) {
  switch ((city || "").trim().toLowerCase()) {
    case "cape town":
      return [-33.9249, 18.4241];
    case "durban":
      return [-29.8587, 31.0218];
    case "soweto":
      return [-26.2678, 27.8585];
    case "pretoria":
      return [-25.7479, 28.2293];
    case "lagos":
      return [6.5244, 3.3792];
    case "nairobi":
      return [-1.2921, 36.8219];
    case "alexandra":
      return [-26.1036, 28.0969];
    default:
      return [-26.2041, 28.0473];
  }
}

function km(lat1, lng1, lat2, lng2) {
  const r = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return 2 * r * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function showOnMap(event, verified, campus, affiliations) {
  if (!event.campusOnly) return true;
  const eventCampus = (event.campus || "").trim();
  const viewerCampus = (campus || "").trim();
  if (!verified || !eventCampus || !viewerCampus || eventCampus.toLowerCase() !== viewerCampus.toLowerCase()) return false;
  if (!event.activity) return true;
  if (!ACTIVITIES.includes(event.activity)) return false;
  return (affiliations || "").split(",").some((part) => part.trim().toLowerCase() === event.activity);
}

function mapEvents(events, placeMode, here, savedCity, verified, campus, affiliations) {
  const hereOk = placeMode === "here" && here;
  return (events || [])
    .map((event) => {
      const prices = (event.ticketTypes || []).map((t) => Number(t.price || 0));
      const max = prices.length ? Math.max(...prices) : 1;
      const min = prices.length ? Math.min(...prices) : 1;
      return {
        id: event.id,
        slug: event.slug,
        title: event.title,
        city: event.city || "",
        interestedCount: Number(event.interestedCount || 0),
        interested: !!event.interested,
        lat: event.lat == null ? null : Number(event.lat),
        lng: event.lng == null ? null : Number(event.lng),
        campusOnly: !!event.studentGated,
        campus: event.campus || "",
        activity: (event.activity || "").trim().toLowerCase(),
        venueName: event.venueName || "",
        admission: max === 0 ? "Free" : min === 0 ? "Free and paid" : "Paid",
      };
    })
    .filter((event) => {
      if (event.lat == null || event.lng == null) return false;
      if (!showOnMap(event, verified, campus, affiliations)) return false;
      if (hereOk) return km(here.lat, here.lng, event.lat, event.lng) <= RADIUS_KM;
      const left = (savedCity || "").trim();
      const right = (event.city || "").trim();
      return left.length > 0 && left.toLowerCase() === right.toLowerCase();
    });
}

function world(lat, lng) {
  const n = 2 ** ZOOM;
  const x = ((lng + 180) / 360) * n;
  const latRad = (lat * Math.PI) / 180;
  const y = ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n;
  return { x, y };
}

function heatWeight(interested) {
  return 1 + Math.max(0, Number(interested) || 0);
}

function Slippy({ lat, lng, pins, heat, onOpen }) {
  const origin = world(lat, lng);
  const cx = Math.floor(origin.x);
  const cy = Math.floor(origin.y);
  const tiles = [];
  for (let dy = -1; dy <= 1; dy += 1) {
    for (let dx = -1; dx <= 1; dx += 1) {
      const x = cx + dx;
      const y = cy + dy;
      tiles.push({
        key: `${x}-${y}`,
        left: (dx + 1) * TILE,
        top: (dy + 1) * TILE,
        uri: `https://tile.openstreetmap.org/${ZOOM}/${x}/${y}.png`,
      });
    }
  }
  return (
    <View style={styles.map}>
      {tiles.map((tile) => (
        <Image key={tile.key} source={{ uri: tile.uri }} style={{ position: "absolute", left: tile.left, top: tile.top, width: TILE, height: TILE }} />
      ))}
      {heat && pins.map((pin) => {
        const point = world(pin.lat, pin.lng);
        const size = 36 + Math.min(80, heatWeight(pin.interestedCount) * 8);
        const left = (point.x - (cx - 1)) * TILE - size / 2;
        const top = (point.y - (cy - 1)) * TILE - size / 2;
        const hot = Math.min(0.55, 0.18 + heatWeight(pin.interestedCount) * 0.04);
        return (
          <View
            key={`heat-${pin.slug}`}
            pointerEvents="none"
            style={{ position: "absolute", left, top, width: size, height: size, borderRadius: size / 2, backgroundColor: heatFill(pin.interestedCount, hot) }}
          />
        );
      })}
      {pins.map((pin) => {
        const point = world(pin.lat, pin.lng);
        const left = (point.x - (cx - 1)) * TILE - 8;
        const top = (point.y - (cy - 1)) * TILE - 8;
        if (left < -20 || top < -20 || left > TILE * 3 || top > TILE * 3) return null;
        return (
          <Pressable
            key={pin.slug}
            onPress={() => onOpen(pin.title)}
            style={{ position: "absolute", left, top, width: 16, height: 16, borderRadius: 8, backgroundColor: "#0B1026", borderWidth: 3, borderColor: "#1558E0" }}
          />
        );
      })}
    </View>
  );
}

function NearbyMap({ events, savedCity, onCity, affiliations, campus, verified, here, placeMode, placeNote, opened, onOpen, onAllow, onCityMode, onInterest }) {
  const shown = mapEvents(events, placeMode, here, savedCity, verified, campus, affiliations);
  const [lat, lng] = placeMode === "here" && here ? [here.lat, here.lng] : cityCenter(savedCity);
  const [heat, setHeat] = useState(true);
  return (
    <View style={{ gap: 8 }}>
      <Text style={styles.h2}>Nearby</Text>
      <Text style={styles.hint}>{placeNote}</Text>
      <TextInput style={styles.input} value={savedCity} onChangeText={onCity} placeholder="Saved city" placeholderTextColor="#9AA8C3" />
      <View style={{ flexDirection: "row", gap: 8 }}>
        <Pressable style={[styles.btn, { flex: 1 }]} onPress={onAllow}>
          <Text style={styles.btnText}>Allow location</Text>
        </Pressable>
        <Pressable style={styles.ghost} onPress={onCityMode}>
          <Text style={styles.ghostText}>Use my saved city</Text>
        </Pressable>
        <Pressable style={heat ? [styles.btn, { flex: 1, backgroundColor: "#7B3FF2" }] : styles.ghost} onPress={() => setHeat((on) => !on)}>
          <Text style={heat ? styles.btnText : styles.ghostText}>{heat ? "Heat on" : "Heat off"}</Text>
        </Pressable>
      </View>
      <Slippy lat={lat} lng={lng} pins={shown} heat={heat} onOpen={onOpen} />
      <Text style={styles.hint}>Map tiles © OpenStreetMap. This position is not kept, and it does not send a notice.</Text>
      {opened ? <Text style={styles.title}>{opened}</Text> : null}
      {shown.map((event) => (
        <Pressable key={event.slug} style={styles.card} onPress={() => onOpen(event.title)}>
          <Text style={styles.gold}>{event.city} · {event.admission}{event.interestedCount > 0 ? ` · ${event.interestedCount} interested` : ""}</Text>
          <Text style={styles.title}>{event.title}</Text>
          <Text style={styles.hint}>{event.venueName}</Text>
          <Pressable onPress={() => onInterest && onInterest(event)}>
            <Text style={styles.gold}>{event.interested ? "Interested" : "Mark interested"}</Text>
          </Pressable>
        </Pressable>
      ))}
    </View>
  );
}

function heatFill(count, hot) {
  const weight = 1 + Math.max(0, Number(count) || 0);
  const hex = weight >= 16 ? "190,24,93" : weight >= 8 ? "91,33,182" : weight >= 3 ? "123,63,242" : "21,88,224";
  return `rgba(${hex}, ${Math.min(0.82, hot + 0.28)})`;
}

const styles = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: "#0B1026" },
  kicker: { color: "#7EB6FF", letterSpacing: 2, textTransform: "uppercase", fontSize: 12 },
  h1: { color: "#FFFFFF", fontSize: 32, fontWeight: "700" },
  h2: { color: "#FFFFFF", fontSize: 22, marginTop: 8 },
  input: { borderColor: "#6A7896", borderWidth: 1, color: "#FFFFFF", padding: 12, borderRadius: 12 },
  btn: { backgroundColor: "#1E6BFF", padding: 14, borderRadius: 14, alignItems: "center" },
  whatsapp: { backgroundColor: "#25D366", padding: 14, borderRadius: 14, alignItems: "center" },
  btnText: { color: "#FFFFFF", fontWeight: "700" },
  whatsappText: { color: "#0B1026", fontWeight: "700" },
  ghost: { flex: 1, borderColor: "#6A7896", borderWidth: 1, padding: 14, borderRadius: 14, alignItems: "center" },
  ghostText: { color: "#FFFFFF", fontWeight: "700" },
  map: { width: TILE * 3, height: TILE * 3, position: "relative", overflow: "hidden", borderRadius: 16, backgroundColor: "#E6E8EE" },
  hint: { color: "#C5D0E6" },
  gold: { color: "#7EB6FF" },
  title: { color: "#FFFFFF", fontSize: 18, fontWeight: "600" },
  card: { backgroundColor: "#1C2230", borderColor: "#6A7896", borderWidth: 1, padding: 14, borderRadius: 16, gap: 8 },
});
