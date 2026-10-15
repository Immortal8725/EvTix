# App links and universal links

Event pages on `https://azantix.co.za/events/{slug}` can open the buyer app. Split, claim, stokvel, and organiser links stay in the browser. Those screens are not in the apps, and claiming the whole site would trap a payment link inside an app that cannot finish it.

The public origin is `PUBLIC_WEB_URL` / `NEXT_PUBLIC_SITE_URL` / `EXPO_PUBLIC_SITE_URL` / the Flutter `SITE_URL` dart-define. The default for all of them is `https://azantix.co.za`. The Android and iOS association files cannot read that env var, so the host below is written into the manifests and must stay the same host as the public site.

The site serves two placeholder files:

- `web/public/.well-known/assetlinks.json`
- `web/public/.well-known/apple-app-site-association` (no file extension; serve it as `application/json`)

They are not live credentials. Android will not auto-verify, and iOS will not open the app, until the placeholders are replaced.

## Replace before a store build

1. Flutter Android package: `za.co.azantix.buyer`. Put the release keystore SHA-256 in place of `REPLACE_WITH_FLUTTER_RELEASE_SHA256`.
   `keytool -list -v -keystore your-release.keystore` and copy the SHA-256 line.
2. Expo Android package: `za.co.azantix.expobuyer`. Put that app’s release SHA-256 in place of `REPLACE_WITH_EXPO_RELEASE_SHA256`. The Expo package is separate so it can be installed next to the Flutter app.
3. Replace every `TEAMID` in the Apple file with the Apple Developer Team ID.
   Flutter bundle id: `za.co.azantix.buyer`. Expo bundle id: `za.co.azantix.expobuyer`.
   These ids use `za.co.azantix.*`, matching the scanner (`za.co.azantix.scanner`). No store listing existed under the old `za.evtix.*` ids, so nothing is lost. The name on the home screen is Azantix.
4. Flutter associated domains are in `mobile/flutter/ios/Runner/Runner.entitlements` (`applinks:azantix.co.za`). The Android host is `azantix.co.za` in `AndroidManifest.xml`. The custom scheme is still `evtix://events/{slug}`.
5. Expo declares the same host in `mobile/buyer/app.json` (`intentFilters` and `associatedDomains`) and the `evtix` scheme.

`autoVerify` is set so a future real fingerprint can take over `/events/*` only. Until the fingerprint is real, https links keep opening in the browser.
