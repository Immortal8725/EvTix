# Azantix buyer (Flutter)

Buyer app for South Africa, Lagos, and Nairobi. It talks to the existing Azantix API. The Expo app in `mobile/buyer` stays until this one reaches parity.

```bash
cd mobile/flutter
flutter pub get
flutter test
flutter build apk
flutter run -d chrome --dart-define=API_URL=http://127.0.0.1:18080
flutter run -d linux --dart-define=API_URL=http://127.0.0.1:18080
```

On an Android device or emulator:

```bash
flutter run --dart-define=API_URL=http://10.0.2.2:18080
```

`API_URL` defaults to `http://127.0.0.1:18080`. On an Android emulator that is `http://10.0.2.2:18080`.

Sign-in sends a one-time code by SMS. The code is not shown. Checkout can claim a free ticket, or start Peach, Paystack, or M-Pesa. If those keys are missing, the app shows that payment is not configured. It never marks an order paid. A ticket QR comes from `GET /api/v1/tickets/{id}/qr` and rotates on the server.

Location is read only after Allow location, once for that visit, and is not stored. The nearby map falls back to the saved city. City notices and WhatsApp stay off until the switches on Campus are saved.

Android 7 and newer (the current Flutter engine floor). The UI stays light for small phones: no map SDK, a small image cache, and one location reading instead of a trail.
