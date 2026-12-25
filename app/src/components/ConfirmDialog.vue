<script setup lang="ts">
// Asks before something is deleted (SCN-CONFIRM). A native modal <dialog>: always in view wherever the
// page is scrolled, with the focus kept inside and given back to the button that opened it. "Zrušit"
// has the focus first, so Enter alone deletes nothing. The dialog stays open until the view takes it
// away, and shows an error (also an expired sign-in) itself, as the page behind cannot be used.
import { onBeforeUnmount, onMounted, ref } from "vue";
import { useI18n } from "vue-i18n";
import { useSession } from "../session";
import SessionError from "./SessionError.vue";

// `label`: the action, on the button and as the dialog's name unless `name` says more. The question is the slot.
defineProps<{ label: string; name?: string }>();
const emit = defineEmits<{ confirm: []; cancel: [] }>();
const { t } = useI18n();
const { busy, error } = useSession();

const dialog = ref<HTMLDialogElement | null>(null);
// An error from before the dialog opened is not about it.
const tried = ref(false);

onMounted(() => dialog.value?.showModal());
// Closing it, not only removing it from the page, gives the focus back.
onBeforeUnmount(() => dialog.value?.close());

function confirm() {
  tried.value = true;
  emit("confirm");
}

// Escape: not while the deletion runs. The view decides, so the dialog does not close by itself.
function onEscape() {
  if (!busy.value) emit("cancel");
}
</script>

<template>
  <!-- `close` comes when the browser closes it on its own (Escape pressed twice). -->
  <dialog ref="dialog" class="confirm" role="alertdialog" :aria-label="name ?? label" @cancel.prevent="onEscape" @close="emit('cancel')">
    <slot />
    <p v-if="busy" class="hint" role="status">{{ t("common.working") }}</p>
    <SessionError v-else-if="tried" :error="error" />
    <p class="actions">
      <button type="button" class="danger" :disabled="busy" @click="confirm">{{ label }}</button>
      <button type="button" autofocus :disabled="busy" @click="emit('cancel')">{{ t("common.cancel") }}</button>
    </p>
  </dialog>
</template>
