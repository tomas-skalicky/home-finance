// The three public Google values the app is built with (see ADR-0003 and docs/google-credentials.md).
// The client secret is deliberately not among them: the app never uses it.

export type GoogleConfigKey = "clientId" | "apiKey" | "projectNumber";

export type GoogleConfigEntry = {
  key: GoogleConfigKey;
  envName: string;
  label: string;
  value: string | undefined;
};

// Vite replaces each import.meta.env.VITE_* expression at build time, so they must be written out.
export const googleConfigEntries: readonly GoogleConfigEntry[] = [
  {
    key: "clientId",
    envName: "VITE_GOOGLE_CLIENT_ID",
    label: "Client ID",
    value: import.meta.env.VITE_GOOGLE_CLIENT_ID,
  },
  {
    key: "apiKey",
    envName: "VITE_GOOGLE_API_KEY",
    label: "API key",
    value: import.meta.env.VITE_GOOGLE_API_KEY,
  },
  {
    key: "projectNumber",
    envName: "VITE_GOOGLE_PROJECT_NUMBER",
    label: "Project number",
    value: import.meta.env.VITE_GOOGLE_PROJECT_NUMBER,
  },
];

export function isSet(entry: GoogleConfigEntry): boolean {
  return entry.value !== undefined && entry.value.trim() !== "";
}

export type GoogleConfig = Record<GoogleConfigKey, string>;

// All three values, or null when any of them is missing.
export function getGoogleConfig(): GoogleConfig | null {
  if (!googleConfigEntries.every(isSet)) return null;
  return Object.fromEntries(googleConfigEntries.map((entry) => [entry.key, entry.value!.trim()])) as GoogleConfig;
}
