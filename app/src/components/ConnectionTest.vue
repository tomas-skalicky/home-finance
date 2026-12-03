<script setup lang="ts">
// End-to-end check of ADR-0003 on a real deployment: sign in, select a spreadsheet in Google Picker,
// read it through the Sheets API. Use the demo spreadsheet with made-up data.
import { Capacitor } from "@capacitor/core";
import { computed, onMounted, onUnmounted, ref } from "vue";
import { getGoogleConfig } from "../config";
import { type AccessToken, preloadSignIn, requestAccessToken, revokeAccessToken } from "../google/auth";
import { type PickedFile, pickSpreadsheet, preloadPicker } from "../google/picker";
import { SheetsApiError, a1Range, getSpreadsheetSummary, getValues, type SpreadsheetSummary } from "../google/sheets";
import { loadSavedSpreadsheet, saveSpreadsheet } from "../settings";

const PREVIEW_CELLS = "A1:H10";
// Google Picker needs the browser's Google session, which the Android app's web view lacks,
// so the app picks in the phone's browser instead (see ADR-0005).
const isNative = Capacitor.isNativePlatform();
const webAppUrl = import.meta.env.VITE_WEB_APP_URL?.trim() || null;
let stopListening: (() => void) | null = null;

const config = getGoogleConfig();
const token = ref<AccessToken | null>(null);
const spreadsheet = ref<PickedFile | null>(loadSavedSpreadsheet());
const summary = ref<SpreadsheetSummary | null>(null);
const selectedSheet = ref<string | null>(null);
const rows = ref<string[][]>([]);
const busy = ref(false);
const error = ref<string | null>(null);

const tokenExpiry = computed(() =>
  token.value?.expiresAt.toLocaleTimeString("cs-CZ", { hour: "2-digit", minute: "2-digit" }),
);

onMounted(async () => {
  if (!config) return;
  if (isNative) {
    const { listenForPickedSpreadsheet } = await import("../google/pickerNative");
    stopListening = await listenForPickedSpreadsheet((picked) => {
      spreadsheet.value = picked;
      saveSpreadsheet(picked);
      if (token.value) void run(loadSummary);
    });
    return;
  }
  // Errors surface again when the user clicks, so they can be ignored here.
  preloadSignIn().catch(() => {});
  preloadPicker().catch(() => {});
});

onUnmounted(() => stopListening?.());

async function run(action: () => Promise<void>) {
  busy.value = true;
  error.value = null;
  try {
    await action();
  } catch (e) {
    if (e instanceof SheetsApiError && e.status === 401) {
      token.value = null;
      error.value = "Platnost přihlášení vypršela. Přihlaste se znovu.";
    } else {
      error.value = e instanceof Error ? e.message : String(e);
    }
  } finally {
    busy.value = false;
  }
}

function signIn() {
  if (!config) return;
  return run(async () => {
    token.value = await requestAccessToken(config.clientId);
    if (spreadsheet.value) await loadSummary();
  });
}

function signOut() {
  const current = token.value;
  token.value = null;
  summary.value = null;
  rows.value = [];
  selectedSheet.value = null;
  if (current) return run(() => revokeAccessToken(current));
}

function pick() {
  if (!config || !token.value) return;
  if (isNative) {
    return run(async () => {
      if (!webAppUrl) throw new Error("VITE_WEB_APP_URL is not set, so the browser cannot be opened");
      const { openPickerInBrowser } = await import("../google/pickerNative");
      await openPickerInBrowser(webAppUrl);
    });
  }
  const accessToken = token.value.value;
  return run(async () => {
    const picked = await pickSpreadsheet({
      accessToken,
      apiKey: config.apiKey,
      projectNumber: config.projectNumber,
    });
    if (!picked) return;
    spreadsheet.value = picked;
    saveSpreadsheet(picked);
    await loadSummary();
  });
}

async function loadSummary() {
  if (!token.value || !spreadsheet.value) return;
  summary.value = null;
  rows.value = [];
  selectedSheet.value = null;
  summary.value = await getSpreadsheetSummary(token.value.value, spreadsheet.value.id);
  const first = summary.value.sheetTitles[0];
  if (first) await loadRows(first);
}

async function loadRows(sheetTitle: string) {
  if (!token.value || !spreadsheet.value) return;
  selectedSheet.value = sheetTitle;
  rows.value = await getValues(token.value.value, spreadsheet.value.id, a1Range(sheetTitle, PREVIEW_CELLS));
}

function showSheet(sheetTitle: string) {
  return run(() => loadRows(sheetTitle));
}

function reload() {
  return run(loadSummary);
}
</script>

<template>
  <section aria-labelledby="connection-test">
    <h2 id="connection-test">Test připojení ke Google</h2>
    <p class="hint">
      Ověří přihlášení, výběr tabulky v Google Picker a čtení přes Sheets API. Vyberte demo tabulku s
      vymyšlenými daty. Data se jen zobrazí, nikam se neukládají.
    </p>

    <p v-if="config && isNative" class="hint">
      Tabulka se vybírá v prohlížeči telefonu, kde jste přihlášeni ke Google. Po výběru se vrátíte sem.
    </p>

    <p v-if="!config" class="hint">Nejdřív doplňte všechny tři hodnoty výše.</p>

    <ol v-else class="steps">
      <li>
        <template v-if="token">
          Přihlášeno, platnost do {{ tokenExpiry }}.
          <button type="button" :disabled="busy" @click="signOut">Odhlásit</button>
        </template>
        <button v-else type="button" :disabled="busy" @click="signIn">Přihlásit se přes Google</button>
      </li>
      <li>
        <button type="button" :disabled="busy || !token" @click="pick">Vybrat tabulku</button>
        <span v-if="spreadsheet">
          Vybraná tabulka: <strong>{{ spreadsheet.name || spreadsheet.id }}</strong>
          <button v-if="token" type="button" :disabled="busy" @click="reload">Načíst znovu</button>
        </span>
      </li>
      <li v-if="summary">
        Listy v tabulce „{{ summary.title }}“:
        <span class="sheets">
          <button
            v-for="title in summary.sheetTitles"
            :key="title"
            type="button"
            :disabled="busy"
            :aria-pressed="title === selectedSheet"
            @click="showSheet(title)"
          >
            {{ title }}
          </button>
        </span>
      </li>
    </ol>

    <p v-if="busy" class="hint" role="status">Pracuji…</p>
    <p v-if="error" class="error" role="alert">Chyba: {{ error }}</p>

    <div v-if="selectedSheet" class="preview">
      <p class="hint">List „{{ selectedSheet }}“, buňky {{ PREVIEW_CELLS }}:</p>
      <p v-if="rows.length === 0" class="hint">Prázdné.</p>
      <table v-else>
        <tbody>
          <tr v-for="(row, rowIndex) in rows" :key="rowIndex">
            <td v-for="(cell, cellIndex) in row" :key="cellIndex">{{ cell }}</td>
          </tr>
        </tbody>
      </table>
    </div>
  </section>
</template>
