<script setup lang="ts">
// Shown by a page instead of its content when nobody is signed in or no spreadsheet is chosen, with
// the error that may have led there.
import { useI18n } from "vue-i18n";
import { useSession } from "../session";
import SessionError from "./SessionError.vue";

const { t } = useI18n();
const { error } = useSession();
</script>

<template>
  <SessionError :error="error" />
  <p class="hint">
    {{ t("errors.needSpreadsheet") }} <a href="#/nastaveni">{{ t("nav.settings") }}</a>
  </p>
</template>
