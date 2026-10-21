import { useEffect, useMemo, useState } from "react";
import { ActivityIndicator, FlatList, Pressable, Text, TextInput, View } from "react-native";
import { api, wake } from "./api";
import { pickableEvents, whenLabel } from "./logic";

/** Choose the event you are working instead of typing its id. Uses the public event list. */
export default function EventPicker({ t, selected, onPick }) {
  const [events, setEvents] = useState(null);
  const [query, setQuery] = useState("");
  const [error, setError] = useState("");

  const [waiting, setWaiting] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    setError("");
    setEvents(null);
    api("/api/v1/events", { retries: 4, onWait: () => setWaiting(true) })
      .then((d) => setEvents(d.events || d.content || []))
      .catch((e) => setError(e.message))
      .finally(() => setWaiting(false));
  }, [attempt]);

  const rows = useMemo(() => pickableEvents(events || [], query), [events, query]);

  if (error)
    return (
      <View style={{ gap: 8 }}>
        <Text style={{ color: t.bad }}>Could not load events: {error}</Text>
        <Pressable accessibilityRole="button" testID="retry-events" onPress={() => { wake(); setAttempt((a) => a + 1); }} style={{ padding: 12, borderRadius: 12, borderWidth: t.borderWidth, borderColor: t.line }}>
          <Text style={{ color: t.accent, fontWeight: "700" }}>Try again</Text>
        </Pressable>
      </View>
    );
  if (!events)
    return (
      <View style={{ gap: 6 }}>
        <ActivityIndicator color={t.accent} />
        {waiting ? <Text style={{ color: t.muted }}>Server is waking up, this can take up to a minute…</Text> : null}
      </View>
    );

  return (
    <View style={{ gap: 8, flex: 1 }}>
      <TextInput
        value={query}
        onChangeText={setQuery}
        placeholder="Search events or venues"
        placeholderTextColor={t.muted}
        style={{ borderColor: t.line, borderWidth: t.borderWidth, color: t.text, backgroundColor: t.input, padding: 12, borderRadius: 12, fontSize: 16 * t.scale }}
      />
      <FlatList
        data={rows}
        keyExtractor={(e) => e.id}
        ListEmptyComponent={<Text style={{ color: t.muted }}>No upcoming events match.</Text>}
        renderItem={({ item }) => {
          const on = item.id === selected?.id;
          return (
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              onPress={() => onPick(item)}
              style={{
                borderColor: on ? t.accent : t.line,
                borderWidth: on ? t.borderWidth + 1 : t.borderWidth,
                backgroundColor: t.card,
                borderRadius: 14,
                padding: 12,
                marginBottom: 8,
              }}
            >
              <Text style={{ color: t.text, fontWeight: "700", fontSize: 16 * t.scale }}>{item.title}</Text>
              <Text style={{ color: t.muted, fontSize: 13 * t.scale }}>
                {[whenLabel(item.startDateTime), item.venueName, item.city].filter(Boolean).join(" · ")}
              </Text>
            </Pressable>
          );
        }}
      />
    </View>
  );
}
