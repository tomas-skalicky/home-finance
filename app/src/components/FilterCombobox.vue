<script setup lang="ts">
// A dropdown of a column's values that narrows as the owner types; picking a value filters by it.
import { computed, ref, useId, watch } from "vue";
import { useI18n } from "vue-i18n";
import { containsText } from "../columnFilters";

const props = defineProps<{ label: string; options: string[]; value: string }>();
const emit = defineEmits<{ pick: [value: string] }>();
const { t } = useI18n();

const listId = useId();
const draft = ref(props.value);
const open = ref(false);
const active = ref(0);
// The chosen value itself does not narrow the list, so another one can be picked right away.
const matching = computed(() => (draft.value === props.value ? props.options : props.options.filter((o) => containsText(o, draft.value))));
watch(
  () => props.value,
  (value) => (draft.value = value),
);

function pick(value: string) {
  draft.value = value;
  open.value = false;
  emit("pick", value);
}
function onInput() {
  open.value = true;
  active.value = 0;
  if (draft.value === "" && props.value !== "") emit("pick", "");
}
function move(step: number) {
  open.value = true;
  active.value = Math.min(Math.max(0, active.value + step), matching.value.length - 1);
}
function onEnter() {
  const option = matching.value[active.value];
  if (open.value && option !== undefined) pick(option);
}
function close() {
  open.value = false;
  draft.value = props.value;
}
</script>

<template>
  <div class="combobox">
    <label>
      <span>{{ label }}</span>
      <input
        v-model="draft"
        type="text"
        role="combobox"
        autocomplete="off"
        :aria-expanded="open"
        :aria-controls="listId"
        @focus="open = true"
        @click="open = true"
        @input="onInput"
        @blur="close"
        @keydown.down.prevent="move(1)"
        @keydown.up.prevent="move(-1)"
        @keydown.enter.prevent="onEnter"
        @keydown.esc="close"
      />
    </label>
    <ul v-if="open" :id="listId" role="listbox" :aria-label="label">
      <li v-for="(option, i) in matching" :key="option" role="option" :aria-selected="i === active" @mousedown.prevent="pick(option)">{{ option }}</li>
      <li v-if="matching.length === 0" class="hint">{{ t("filters.noOption") }}</li>
    </ul>
  </div>
</template>
