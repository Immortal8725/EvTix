// Server error tracking. Off unless SENTRY_DSN (or NEXT_PUBLIC_SENTRY_DSN) is set.
import * as Sentry from "@sentry/nextjs";

const dsn = process.env.SENTRY_DSN || process.env.NEXT_PUBLIC_SENTRY_DSN;

export async function register() {
  if (!dsn) return;
  Sentry.init({ dsn, environment: process.env.VERCEL_ENV || "production", sendDefaultPii: false, tracesSampleRate: 0 });
}

export const onRequestError: typeof Sentry.captureRequestError = (...args) => {
  if (dsn) Sentry.captureRequestError(...args);
};
