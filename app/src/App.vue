<script setup lang="ts">
import { Capacitor } from "@capacitor/core";
import { PICK_FOR_APP_PARAM } from "./appLink";
import ConnectionTest from "./components/ConnectionTest.vue";
import PickForApp from "./components/PickForApp.vue";
import { googleConfigEntries, isSet } from "./config";
import { takeRedirectResult } from "./google/auth";

const missing = googleConfigEntries.filter((entry) => !isSet(entry));
// The Android app opens the web app in the phone's browser to pick a spreadsheet (see ADR-0005).
// Only that page uses redirect sign-in, so a redirect result also means "pick for the app".
const native = Capacitor.isNativePlatform();
const redirect = native ? null : takeRedirectResult();
const pickForApp = !native && (redirect !== null || new URLSearchParams(location.search).has(PICK_FOR_APP_PARAM));
</script>

<template>
  <PickForApp v-if="pickForApp" :redirect="redirect" />
  <main v-else>
    <h1>Domácí finance</h1>
    <p>Daňová evidence pronajímaných nemovitostí. Aplikace je zatím ve vývoji.</p>

    <section aria-labelledby="google-config">
      <h2 id="google-config">Nastavení Google</h2>
      <!-- Shows only whether each value is set, never the value itself. -->
      <ul class="config">
        <li v-for="entry in googleConfigEntries" :key="entry.key">
          <span>{{ entry.label }}</span>
          <span :class="isSet(entry) ? 'ok' : 'missing'">
            {{ isSet(entry) ? "nastaveno" : "chybí" }}
          </span>
        </li>
      </ul>
      <p v-if="missing.length > 0" class="hint">
        Chybějící hodnoty doplňte do souboru <code>app/.env</code> (lokálně) nebo do proměnných
        GitHub Actions (nasazení): {{ missing.map((entry) => entry.envName).join(", ") }}.
      </p>
    </section>

    <ConnectionTest />
  </main>
</template>
