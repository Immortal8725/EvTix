# App links and universal links

Event pages on `https://scan-xi.vercel.app/events/{slug}` can open the buyer app. Split, claim, stokvel, and organiser links stay in the browser. Those screens are not in the apps, and claiming the whole site would trap a payment link inside an app that cannot finish it.

The site serves two placeholder files:

- `web/public/.well-known/assetlinks.json`
- `web/public/.well-known/apple-app-site-association` (no file extension; serve it as `application/json`)

They are not live credentials. Android will not auto-verify, and iOS will not open the app, until the placeholders are replaced.

## Replace before a store build

1. Flutter Android package: `za.evtix.evtix_buyer`. Put the release keystore SHA-256 in place of `REPLACE_WITH_FLUTTER_RELEASE_SHA256`.
   `keytool -list -v -keystore your-release.keystore` and copy the SHA-256 line.
2. Expo Android package: `za.evtix.expo.buyer`. Put that app’s release SHA-256 in place of `REPLACE_WITH_EXPO_RELEASE_SHA256`. The Expo package is separate so it can be installed next to the Flutter app.
3. Replace every `TEAMID` in the Apple file with the Apple Developer Team ID.
   Flutter bundle id: `za.evtix.evtixBuyer`. Expo bundle id: `za.evtix.expoBuyer`.
4. Flutter associated domains are in `mobile/flutter/ios/Runner/Runner.entitlements` (`applinks:scan-xi.vercel.app`). The custom scheme is `evtix://events/{slug}`.
5. Expo declares the same host in `mobile/buyer/app.json` (`intentFilters` and `associatedDomains`) and the `evtix` scheme.

`autoVerify` is set so a future real fingerprint can take over `/events/*` only. Until the fingerprint is real, https links keep opening in the browser.
