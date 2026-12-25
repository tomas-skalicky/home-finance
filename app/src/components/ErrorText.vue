<script setup lang="ts">
// An error in the owner's language, with the technical text behind "Podrobnosti" (SCN-ERRORS).
import { useI18n } from "vue-i18n";
import type { ShownError } from "../errors";

defineProps<{ error: ShownError }>();
const { t } = useI18n();
</script>

<template>
  <p class="error" role="alert">{{ t(error.key, error.params ?? {}) }}</p>
  <details v-if="error.details" class="error-details">
    <summary>{{ t("errors.details") }}</summary>
    <p>{{ error.details }}</p>
  </details>
</template>
