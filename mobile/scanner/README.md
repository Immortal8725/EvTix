# Azantix Scanner (Expo)

Gate app for QR + physical NTAG216 wristbands. Local CRDT (first scan wins) replicates over the live-gate WebSocket hub on venue Wi-Fi so four disconnected doors do not double-admit.

```bash
cd mobile/scanner
npx expo prebuild
npx expo run:android   # NFC needs a dev client, not Expo Go
```

Env: `EXPO_PUBLIC_API_URL`, `EXPO_PUBLIC_LIVE_URL` (laptop on the same Wi-Fi as the scanners, running `node live/index.mjs`).

Pre-reg desk: **Write NFC-VLATHABO1** onto an NTAG216, then **Read NTAG216** at the gate.
