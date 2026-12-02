<script setup lang="ts">
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import SessionError from "../components/SessionError.vue";
import { googleConfigEntries, isSet } from "../config";
import { LOCALES, LOCALE_NAMES, LOCALE_TAGS, type Locale, currentLocale, setLocale } from "../i18n";
import { useSession } from "../session";

const { t } = useI18n();
const { config, isNative, token, spreadsheet, busy, error, signIn, signOut, pick, createDemo } = useSession();

const missing = googleConfigEntries.filter((entry) => !isSet(entry));
const locale = computed({
  get: () => currentLocale(),
  set: (value: Locale) => setLocale(value),
});
const tokenExpiry = computed(() =>
  token.value?.expiresAt.toLocaleTimeString(LOCALE_TAGS[locale.value], { hour: "2-digit", minute: "2-digit" }),
);
</script>

<template>
  <section aria-labelledby="account">
    <h2 id="account">{{ t("account.title") }}</h2>
    <p v-if="!config" class="hint">{{ t("google.missingHint", { file: "app/.env", names: missing.map((e) => e.envName).join(", ") }) }}</p>
    <p v-else-if="token">
      {{ t("account.signedIn", { time: tokenExpiry }) }}
      <button type="button" :disabled="busy" @click="signOut">{{ t("account.signOut") }}</button>
    </p>
    <p v-else>
      <button type="button" :disabled="busy" @click="signIn">{{ t("account.signIn") }}</button>
    </p>
  </section>

  <section aria-labelledby="spreadsheet">
    <h2 id="spreadsheet">{{ t("spreadsheet.title") }}</h2>
    <p v-if="spreadsheet">{{ t("spreadsheet.selected", { name: spreadsheet.name || spreadsheet.id }) }}</p>
    <p v-else class="hint">{{ t("spreadsheet.none") }}</p>
    <p v-if="isNative" class="hint">{{ t("spreadsheet.nativeHint") }}</p>
    <p class="actions">
      <button type="button" :disabled="busy || !token" @click="pick">{{ t("spreadsheet.pick") }}</button>
      <button type="button" :disabled="busy || !token" @click="createDemo">{{ t("spreadsheet.createDemo") }}</button>
    </p>
    <p class="hint">{{ t("spreadsheet.demoHint") }}</p>
  </section>

  <p v-if="busy" class="hint" role="status">{{ t("common.working") }}</p>
  <SessionError :error="error" />

  <section aria-labelledby="language">
    <h2 id="language">{{ t("language.title") }}</h2>
    <p class="choices">
      <label v-for="code in LOCALES" :key="code">
        <input v-model="locale" type="radio" name="locale" :value="code" />
        {{ LOCALE_NAMES[code] }}
      </label>
    </p>
  </section>

  <section aria-labelledby="google-config">
    <h2 id="google-config">{{ t("google.title") }}</h2>
    <!-- Shows only whether each value is set, never the value itself. -->
    <ul class="config">
      <li v-for="entry in googleConfigEntries" :key="entry.key">
        <span>{{ entry.label }}</span>
        <span :class="isSet(entry) ? 'ok' : 'missing'">{{ isSet(entry) ? t("google.set") : t("google.missing") }}</span>
      </li>
    </ul>
  </section>
</template>
