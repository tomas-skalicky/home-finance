<script setup lang="ts">
// The error of the last action. An expired sign-in is shown for as long as it lasts, with a button to
// sign in again on the same page, so a form left open can be saved afterwards (SCN-SESSION-EXPIRED).
import { useI18n } from "vue-i18n";
import { SESSION_EXPIRED, type SessionError, useSession } from "../session";

// `noSignIn`: the page has its own sign-in button (Settings).
defineProps<{ error: SessionError | null; noSignIn?: boolean }>();
const { t } = useI18n();
const { expired, busy, signIn } = useSession();
</script>

<template>
  <p v-if="expired" class="error" role="alert">{{ t(SESSION_EXPIRED) }}</p>
  <p v-if="expired && !noSignIn" class="actions">
    <button type="button" class="primary" :disabled="busy" @click="signIn">{{ t("account.signInAgain") }}</button>
  </p>
  <p v-if="error && !(expired && error.key === SESSION_EXPIRED)" class="error" role="alert">{{ t(error.key, error.params ?? {}) }}</p>
</template>
