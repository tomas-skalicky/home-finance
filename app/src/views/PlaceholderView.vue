<script setup lang="ts">
// Stands in for a screen that is still being built.
defineProps<{ title: string }>();
</script>

<template>
  <h2>{{ title }}</h2>
  <p class="hint">{{ $t("placeholder") }}</p>
</template>
