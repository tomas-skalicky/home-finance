<script setup lang="ts">
// Runs in the phone's browser, opened by the Android app (see ADR-0005). Here Google Picker has the
// browser's Google session, which the app's web view lacks. The picked file goes back to the app
// through a link; nothing is stored in this browser.
import { onMounted, ref } from "vue";
import { STATE_PARAM, buildPickedLink, isValidState } from "../appLink";
import { getGoogleConfig } from "../config";
import { type RedirectResult, redirectSignInUrl } from "../google/auth";
import { type PickedFile, pickSpreadsheet, preloadPicker } from "../google/picker";

const props = defineProps<{ redirect: RedirectResult | null }>();

const config = getGoogleConfig();
// The app's one-time state arrives in the query string, and comes back from Google's redirect.
const candidate = props.redirect ? props.redirect.state : new URLSearchParams(location.search).get(STATE_PARAM);
const state = isValidState(candidate) ? candidate : null;
const redirectUri = location.origin + location.pathname;

const accessToken = ref<string | null>(props.redirect && "token" in props.redirect ? props.redirect.token.value : null);
const picked = ref<PickedFile | null>(null);
const returnLink = ref<string | null>(null);
const busy = ref(false);
const error = ref<string | null>(props.redirect && "error" in props.redirect ? props.redirect.error : null);

onMounted(() => {
  if (!config || !state) return;
  preloadPicker().catch(() => {});
  // Back from Google's sign-in: go straight on to choosing the spreadsheet.
  if (accessToken.value) void pick();
});

async function run(action: () => Promise<void>) {
  busy.value = true;
  error.value = null;
  try {
    await action();
  } catch (e) {
    error.value = e instanceof Error ? e.message : String(e);
  } finally {
    busy.value = false;
  }
}

function signIn() {
  if (!config || !state) return;
  location.href = redirectSignInUrl(config.clientId, redirectUri, state);
}

function pick() {
  if (!config || !accessToken.value || !state) return;
  const token = accessToken.value;
  return run(async () => {
    const file = await pickSpreadsheet({ accessToken: token, apiKey: config.apiKey, projectNumber: config.projectNumber });
    if (!file) return;
    picked.value = file;
    returnLink.value = buildPickedLink(file, state);
    // Hand over right away; the link below stays as a fallback if the browser asks first.
    location.href = returnLink.value;
  });
}
</script>

<template>
  <main>
    <h1>Domácí finance</h1>
    <h2>Výběr tabulky pro aplikaci</h2>

    <p v-if="!config" class="error" role="alert">Chyba: aplikace nemá nastavené hodnoty Google.</p>
    <p v-else-if="!state" class="error" role="alert">
      Chyba: odkaz je neplatný. Spusťte výběr znovu z aplikace v telefonu.
    </p>

    <template v-else>
      <p class="hint">
        Vyberte tabulku zde v prohlížeči. Aplikace pak dostane jen její identifikátor a název.
      </p>
      <ol class="steps">
        <li>
          <span v-if="accessToken">Přihlášeno.</span>
          <button v-else type="button" :disabled="busy" @click="signIn">Přihlásit se přes Google</button>
        </li>
        <li>
          <button type="button" :disabled="busy || !accessToken" @click="pick">Vybrat tabulku</button>
        </li>
        <li v-if="picked && returnLink">
          Vybráno: <strong>{{ picked.name || picked.id }}</strong>.
          <a :href="returnLink">Vrátit se do aplikace</a>
        </li>
      </ol>
      <p v-if="busy" class="hint" role="status">Pracuji…</p>
      <p v-if="error" class="error" role="alert">Chyba: {{ error }}</p>
    </template>
  </main>
</template>
