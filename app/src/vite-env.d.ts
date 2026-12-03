// Build-time values from app/.env (local) or GitHub Actions variables (deployment). See ADR-0003.
interface ImportMetaEnv {
  readonly VITE_GOOGLE_CLIENT_ID?: string;
  readonly VITE_GOOGLE_API_KEY?: string;
  readonly VITE_GOOGLE_PROJECT_NUMBER?: string;
  // Android only: the web app the phone's browser opens to pick a spreadsheet (see ADR-0005).
  readonly VITE_WEB_APP_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
