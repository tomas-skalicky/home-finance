<script setup lang="ts">
import ConnectionTest from "./components/ConnectionTest.vue";
import { googleConfigEntries, isSet } from "./config";

const missing = googleConfigEntries.filter((entry) => !isSet(entry));
</script>

<template>
  <main>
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
