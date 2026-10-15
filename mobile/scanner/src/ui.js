import { Pressable, Text, View } from "react-native";

// Small shared pieces that read the current palette (t) passed down from App.

export function Btn({ t, label, onPress, ghost, disabled, testID }) {
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={{
        backgroundColor: ghost ? "transparent" : t.accent,
        borderColor: t.accent,
        borderWidth: ghost ? t.borderWidth + 0.5 : 0,
        paddingVertical: 14 * t.scale,
        paddingHorizontal: 16,
        borderRadius: 14,
        alignItems: "center",
        opacity: disabled ? 0.5 : 1,
      }}
    >
      <Text style={{ color: ghost ? t.text : t.onAccent, fontWeight: "700", fontSize: 16 * t.scale }}>{label}</Text>
    </Pressable>
  );
}

export function Card({ t, children, style }) {
  return (
    <View style={[{ backgroundColor: t.card, borderColor: t.line, borderWidth: t.borderWidth, borderRadius: 16, padding: 14, gap: 6 }, style]}>
      {children}
    </View>
  );
}

export function Kicker({ t, children }) {
  return <Text style={{ color: t.accent, letterSpacing: 2, textTransform: "uppercase", fontSize: 12 * t.scale, fontWeight: "700" }}>{children}</Text>;
}

export function Chip({ t, label, on, onPress }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: !!on }}
      onPress={onPress}
      style={{
        backgroundColor: on ? t.accent : "transparent",
        borderColor: t.accent,
        borderWidth: t.borderWidth,
        borderRadius: 20,
        paddingVertical: 8,
        paddingHorizontal: 14,
      }}
    >
      <Text style={{ color: on ? t.onAccent : t.text, fontWeight: "700", fontSize: 14 * t.scale }}>{label}</Text>
    </Pressable>
  );
}
