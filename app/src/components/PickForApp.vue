<script setup lang="ts">
// Runs in the phone's browser, opened by the Android app (see ADR-0005). Here Google Picker has the
// browser's Google session, which the app's web view lacks. The picked file goes back to the app
// through a link; nothing is stored in this browser.
import { onMounted, ref } from "vue";
import { useI18n } from "vue-i18n";
import { STATE_PARAM, buildPickedLink, isValidState } from "../appLink";
import { getGoogleConfig } from "../config";
import { type ShownError, describeError } from "../errors";
import { type RedirectResult, redirectSignInUrl } from "../google/auth";
import { type PickedFile, pickSpreadsheet, preloadPicker } from "../google/picker";
import AppBrand from "./AppBrand.vue";
import ErrorText from "./ErrorText.vue";

const props = defineProps<{ redirect: RedirectResult | null }>();
const { t } = useI18n();

const config = getGoogleConfig();
// The app's one-time state arrives in the query string, and comes back from Google's redirect.
const candidate = props.redirect ? props.redirect.state : new URLSearchParams(location.search).get(STATE_PARAM);
const state = isValidState(candidate) ? candidate : null;
const redirectUri = location.origin + location.pathname;

const accessToken = ref<string | null>(props.redirect && "token" in props.redirect ? props.redirect.token.value : null);
const picked = ref<PickedFile | null>(null);
const returnLink = ref<string | null>(null);
const busy = ref(false);
const error = ref<ShownError | null>(props.redirect && "error" in props.redirect ? describeError(props.redirect.error) : null);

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
    error.value = describeError(e);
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
  <main class="pick-page">
    <AppBrand />
    <div class="card">
      <h2>{{ t("pickForApp.title") }}</h2>

      <p v-if="!config" class="error" role="alert">{{ t("common.error", { message: t("pickForApp.noConfig") }) }}</p>
      <p v-else-if="!state" class="error" role="alert">{{ t("common.error", { message: t("pickForApp.badLink") }) }}</p>

      <template v-else>
        <p class="hint">{{ t("pickForApp.hint") }}</p>
        <ol class="steps">
          <li>
            <span v-if="accessToken">{{ t("pickForApp.signedIn") }}</span>
            <button v-else type="button" class="primary" :disabled="busy" @click="signIn">{{ t("account.signIn") }}</button>
          </li>
          <li>
            <button type="button" :class="{ primary: accessToken }" :disabled="busy || !accessToken" @click="pick">{{ t("spreadsheet.pick") }}</button>
          </li>
          <li v-if="picked && returnLink">
            {{ t("pickForApp.picked", { name: picked.name || picked.id }) }}
            <a :href="returnLink">{{ t("pickForApp.backToApp") }}</a>
          </li>
        </ol>
        <p v-if="busy" class="hint" role="status">{{ t("common.working") }}</p>
        <ErrorText v-if="error" :error="error" />
      </template>
    </div>
  </main>
</template>
