<script setup lang="ts">
// The app's name with its logo (the same house as the favicon), above every page.
defineProps<{ subtitle?: boolean }>();
</script>

<template>
  <div class="app-brand">
    <svg class="app-logo" viewBox="0 0 32 32" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id="app-logo-bg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stop-color="#16916f" />
          <stop offset="1" stop-color="#0b5a46" />
        </linearGradient>
      </defs>
      <rect width="32" height="32" rx="7" fill="url(#app-logo-bg)" />
      <path d="M8 17 16 9l8 8v7a1 1 0 0 1-1 1h-5v-5h-4v5H9a1 1 0 0 1-1-1z" fill="#fff" />
    </svg>
    <div class="app-title">
      <h1>{{ $t("app.title") }}</h1>
      <p v-if="subtitle" class="hint">{{ $t("app.subtitle") }}</p>
    </div>
  </div>
</template>
