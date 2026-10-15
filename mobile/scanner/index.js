import { registerRootComponent } from "expo";
import * as Sentry from "@sentry/react-native";
import App from "./App";

// Error tracking is off unless the build sets EXPO_PUBLIC_SENTRY_DSN.
const dsn = process.env.EXPO_PUBLIC_SENTRY_DSN;
if (dsn) {
  Sentry.init({ dsn, sendDefaultPii: false, tracesSampleRate: 0, environment: process.env.EXPO_PUBLIC_APP_ENV || "production" });
}

registerRootComponent(dsn ? Sentry.wrap(App) : App);
