<script setup lang="ts">
// Shown while records are selected (SCN-BULK-DELETE): how many, deleting them, and letting them go.
// A list may put its own actions on the selection into the slot, before "Smazat vybrané"
// ("Opakované položky": "Zapsat vybrané", SCN-TEMPLATE-RECORD).
import { useI18n } from "vue-i18n";

defineProps<{ count: number; busy: boolean }>();
defineEmits<{ delete: []; clear: [] }>();
const { t } = useI18n();
</script>

<template>
  <div v-if="count > 0" class="selection-bar" role="region" :aria-label="t('selection.label')">
    <strong>{{ t("selection.count", { n: count }) }}</strong>
    <slot />
    <button type="button" class="ghost-danger" :disabled="busy" @click="$emit('delete')">{{ t("selection.delete", { n: count }) }}</button>
    <button type="button" :disabled="busy" @click="$emit('clear')">{{ t("selection.clear") }}</button>
  </div>
</template>
