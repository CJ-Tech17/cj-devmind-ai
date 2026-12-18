import * as Sentry from "@sentry/node";

const sentryDsn = process.env.SENTRY_DSN;

if (sentryDsn) {
  Sentry.init({
    dsn: sentryDsn,
    release: process.env.SENTRY_RELEASE || "cj-devmind-ai@0.1.0",
    environment: process.env.SENTRY_ENVIRONMENT || process.env.NODE_ENV || "development",
    tracesSampleRate: 1.0,
    debug: process.env.SENTRY_DEBUG === "true"
  });

  console.log("Sentry instrumentation initialized.");
} else {
  console.log("Sentry reporting is currently disabled.");
}

export { Sentry };
