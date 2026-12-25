import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Pressable, Text, Vibration, View } from "react-native";
import { buttonOutcome, OUTCOME_HOLD_MS, vibrationPattern } from "./logic";

// Small shared pieces that read the current palette (t) passed down from App.

export function Btn({ t, label, onPress, ghost, disabled, testID }) {
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={{
        backgroundColor: ghost ? "transparent" : t.action || t.accent,
        borderColor: t.accent,
        borderWidth: ghost ? t.borderWidth + 0.5 : 0,
        paddingVertical: 14 * t.scale,
        paddingHorizontal: 16,
        borderRadius: 14,
        alignItems: "center",
        opacity: disabled ? 0.5 : 1,
      }}
    >
      <Text style={{ color: ghost ? t.text : t.onAction || t.onAccent, fontWeight: "700", fontSize: 16 * t.scale }}>{label}</Text>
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

/**
 * An admit or check button that shows its own outcome. While run() is in flight it reads "Checking…" with a
 * spinner and ignores taps. Then it turns green ("Let in ✓ name"), red ("✗ Wrong code") or amber (offline)
 * for about 3 seconds, or until resetKey changes, and buzzes once for let in, twice for refused.
 * run() returns the API result ({ severity, firstName, ticketType, message } or { offline: true }), or null to skip.
 */
export function ActionBtn({ t, label, run, resetKey, onDone, testID, disabled }) {
  const [busy, setBusy] = useState(false);
  const [out, setOut] = useState(null);
  const timer = useRef(null);
  const lock = useRef(false);
  useEffect(() => () => clearTimeout(timer.current), []);
  useEffect(() => {
    clearTimeout(timer.current);
    setOut(null);
  }, [resetKey]);

  async function press() {
    if (lock.current || disabled) return;
    lock.current = true;
    clearTimeout(timer.current);
    setOut(null);
    setBusy(true);
    let o = null;
    try {
      const r = await run();
      if (r) o = buttonOutcome(r);
    } catch (e) {
      o = e && e.offline ? { tone: "bad", label: "✗ No signal, try again" } : buttonOutcome({ severity: "red", message: e?.message });
    }
    setBusy(false);
    lock.current = false;
    if (!o) return;
    try { Vibration.vibrate(vibrationPattern(o.tone)); } catch { /* no vibrator */ }
    setOut(o);
    onDone && onDone(o);
    timer.current = setTimeout(() => setOut(null), OUTCOME_HOLD_MS);
  }

  const bg = out ? { ok: t.ok, warn: t.warn, bad: t.bad }[out.tone] : t.accent;
  const fg = out ? t.onTone : t.onAccent;
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityState={{ busy, disabled: busy || !!disabled }}
      accessibilityLiveRegion="polite"
      accessibilityLabel={busy ? "Checking" : out ? out.label : label}
      disabled={busy || !!disabled}
      onPress={press}
      style={({ pressed }) => ({
        backgroundColor: bg,
        paddingVertical: 14 * t.scale,
        paddingHorizontal: 16,
        borderRadius: 14,
        alignItems: "center",
        justifyContent: "center",
        flexDirection: "row",
        gap: 10,
        minHeight: 52 * t.scale,
        opacity: disabled && !busy ? 0.5 : 1,
        transform: [{ scale: busy || pressed ? 0.97 : 1 }],
      })}
    >
      {busy && <ActivityIndicator color={fg} />}
      <Text style={{ color: fg, fontWeight: "800", fontSize: 16 * t.scale }}>{busy ? "Checking…" : out ? out.label : label}</Text>
    </Pressable>
  );
}
