import type { CapacitorConfig } from "@capacitor/cli";

// Android app (see ADR-0002 and ADR-0003). It runs the same web build as GitHub Pages, from
// https://localhost inside the APK. That origin must be in the API key's allowed referrers
// for Google Picker (see docs/google-credentials.md).
const config: CapacitorConfig = {
  appId: "io.github.tomasskalicky.homefinance",
  appName: "Domácí finance",
  webDir: "dist",
  // Debug builds would otherwise write every plugin result to the system log, including Google's
  // access token, ID token and the user's profile.
  loggingBehavior: "none",
  android: {
    // The APK has no other use for plain HTTP.
    allowMixedContent: false,
  },
};

export default config;
