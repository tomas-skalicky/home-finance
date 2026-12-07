<script setup lang="ts">
// One filter field per column of a list (SCN-COLUMN-FILTER): a dropdown for a small domain, an
// exact value or a range for dates and numbers, and a text applied with Enter for a large domain.
// The fields are rendered only while the panel is open.
import { computed, reactive, ref } from "vue";
import { useI18n } from "vue-i18n";
import { type ColumnFilter, type FilterColumn, type Filters, parseNumber } from "../columnFilters";
import FilterCombobox from "./FilterCombobox.vue";

const props = defineProps<{ columns: FilterColumn[] }>();
const filters = defineModel<Filters>({ required: true });
const { t } = useI18n();

const open = ref(false);
const count = computed(() => Object.keys(filters.value).length);

function set(key: number, filter: ColumnFilter | null) {
  const next = { ...filters.value };
  if (filter) next[key] = filter;
  else delete next[key];
  filters.value = next;
}

// What is typed into the date, number and text fields, which may differ from what filters.
type Draft = { exact: boolean; from: string; to: string; text: string };
const drafts = reactive<Record<number, Draft>>({});
function draftOf(key: number): Draft {
  const filter = filters.value[key];
  return (drafts[key] ??= {
    exact: filter && "exact" in filter ? filter.exact : false,
    from: filter && "from" in filter ? filter.from : "",
    to: filter && "to" in filter ? filter.to : "",
    text: filter?.kind === "text" ? filter.text : "",
  });
}

function applyBounds(key: number, kind: "date" | "number") {
  const { exact, from, to } = draftOf(key);
  set(key, from.trim() || (!exact && to.trim()) ? { kind, exact, from, to } : null);
}
const invalid = (text: string) => text.trim() !== "" && parseNumber(text) === null;
function applyText(key: number) {
  const { text } = draftOf(key);
  set(key, text.trim() ? { kind: "text", text } : null);
}
const chosen = (key: number) => {
  const filter = filters.value[key];
  return filter?.kind === "value" ? filter.value : "";
};

function clear() {
  for (const key of Object.keys(drafts)) delete drafts[Number(key)];
  filters.value = {};
  // Remounts the fields, so what was typed goes too.
  generation.value++;
}
const generation = ref(0);
</script>

<template>
  <section class="filters" :aria-label="t('filters.title')">
    <div class="filters-bar">
      <button type="button" :aria-expanded="open" @click="open = !open">
        {{ count > 0 ? t("filters.titleActive", { count }) : t("filters.title") }}
      </button>
      <button v-if="count > 0" type="button" class="link" @click="clear">{{ t("filters.clear") }}</button>
    </div>
    <div v-if="open" :key="generation" class="filter-fields">
      <template v-for="column in props.columns" :key="`${column.key}-${column.kind}`">
        <FilterCombobox
          v-if="column.kind === 'choice'"
          :label="column.label"
          :options="column.options"
          :value="chosen(column.key)"
          @pick="set(column.key, $event ? { kind: 'value', value: $event } : null)"
        />
        <label v-else-if="column.kind === 'text'">
          <span>{{ column.label }}</span>
          <input v-model="draftOf(column.key).text" type="text" enterkeyhint="search" @keydown.enter.prevent="applyText(column.key)" />
          <small class="hint">{{ t("filters.enter") }}</small>
        </label>
        <fieldset v-else>
          <legend>{{ column.label }}</legend>
          <select v-model="draftOf(column.key).exact" :aria-label="t('filters.mode')" @change="applyBounds(column.key, column.kind)">
            <option :value="false">{{ t("filters.range") }}</option>
            <option :value="true">{{ t("filters.exact") }}</option>
          </select>
          <input
            v-model="draftOf(column.key).from"
            :type="column.kind === 'date' ? 'date' : 'text'"
            :inputmode="column.kind === 'number' ? 'decimal' : undefined"
            :aria-label="draftOf(column.key).exact ? t('filters.value') : t('filters.from')"
            :placeholder="draftOf(column.key).exact ? t('filters.value') : t('filters.from')"
            :aria-invalid="column.kind === 'number' && invalid(draftOf(column.key).from) ? 'true' : undefined"
            @input="applyBounds(column.key, column.kind)"
          />
          <input
            v-if="!draftOf(column.key).exact"
            v-model="draftOf(column.key).to"
            :type="column.kind === 'date' ? 'date' : 'text'"
            :inputmode="column.kind === 'number' ? 'decimal' : undefined"
            :aria-label="t('filters.to')"
            :placeholder="t('filters.to')"
            :aria-invalid="column.kind === 'number' && invalid(draftOf(column.key).to) ? 'true' : undefined"
            @input="applyBounds(column.key, column.kind)"
          />
        </fieldset>
      </template>
    </div>
  </section>
</template>
