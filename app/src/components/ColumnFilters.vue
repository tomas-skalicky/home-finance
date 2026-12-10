<script setup lang="ts">
// The column filters of a list (SCN-COLUMN-FILTER): the owner picks a column and gets the field for
// it (a dropdown, an exact value or range, or a text applied with Enter). Every applied filter is a
// chip after the slot's content ("Kontrola dat"), removed on its own. A date column also offers
// periods counted back from today ("Dnes", "Tento kalendářní měsíc", …).
import { czechDate, parseDate } from "@home-finance/rules";
import { computed, reactive, ref } from "vue";
import { useI18n } from "vue-i18n";
import { type ColumnFilter, DATE_PERIODS, type DatePeriod, type FilterColumn, type Filters, activeFilters, isDatePeriod, parseNumber } from "../columnFilters";
import FilterCombobox from "./FilterCombobox.vue";

const props = defineProps<{ columns: FilterColumn[] }>();
const filters = defineModel<Filters>({ required: true });
const { t } = useI18n();

const selected = ref("");
const column = computed(() => props.columns.find((c) => c.key === selected.value));
const applied = computed(() => activeFilters(filters.value, props.columns));

function set(key: string, filter: ColumnFilter | null) {
  const next = { ...filters.value };
  if (filter) next[key] = filter;
  else delete next[key];
  filters.value = next;
}

// What is typed into the date, number and text fields, which may differ from what filters.
type Draft = { exact: boolean; from: string; to: string; text: string; period: DatePeriod | "" };
const drafts = reactive<Record<string, Draft>>({});
function draftOf(key: string): Draft {
  const filter = filters.value[key];
  return (drafts[key] ??= {
    exact: filter && "exact" in filter ? filter.exact : false,
    from: filter && "from" in filter ? filter.from : "",
    to: filter && "to" in filter ? filter.to : "",
    text: filter?.kind === "text" ? filter.text : "",
    period: filter?.kind === "date" && isDatePeriod(filter.period) ? filter.period : "",
  });
}

function applyBounds(key: string, kind: "date" | "number") {
  const draft = draftOf(key);
  if (kind === "date" && draft.period) {
    set(key, { kind, exact: false, from: "", to: "", period: draft.period });
    return;
  }
  // A range takes dates only: a text chosen for the exact match is dropped.
  if (kind === "date" && !draft.exact && parseDate(draft.from) === null) draft.from = "";
  const { exact, from, to } = draft;
  set(key, from.trim() || (!exact && to.trim()) ? { kind, exact, from, to } : null);
}
// "Způsob filtrování": a range, an exact value, or (dates only) a period.
type Mode = "range" | "exact" | DatePeriod;
const modeOf = (key: string): Mode => draftOf(key).period || (draftOf(key).exact ? "exact" : "range");
function setMode(key: string, kind: "date" | "number", mode: string) {
  const draft = draftOf(key);
  draft.period = kind === "date" && isDatePeriod(mode) ? mode : "";
  draft.exact = mode === "exact";
  applyBounds(key, kind);
}
const invalid = (text: string) => text.trim() !== "" && parseNumber(text) === null;
function applyText(key: string) {
  const { text } = draftOf(key);
  set(key, text.trim() ? { kind: "text", text } : null);
}
const chosen = (key: string) => {
  const filter = filters.value[key];
  return filter?.kind === "value" ? filter.value : "";
};

function chipText(key: string, filter: ColumnFilter): string {
  if (filter.kind === "value") return `${key}: ${filter.value}`;
  if (filter.kind === "text") return t("filters.chipText", { column: key, text: filter.text });
  if (filter.kind === "date" && isDatePeriod(filter.period)) return `${key}: ${t(`filters.period.${filter.period}`).toLocaleLowerCase()}`;
  const show = (text: string) => {
    const date = filter.kind === "date" ? parseDate(text) : null;
    return date ? czechDate(date) : text.trim();
  };
  if (filter.exact) return `${key}: ${show(filter.from)}`;
  const from = filter.from.trim() && `${t("filters.from").toLocaleLowerCase()} ${show(filter.from)}`;
  const to = filter.to.trim() && `${t("filters.to").toLocaleLowerCase()} ${show(filter.to)}`;
  return `${key}: ${[from, to].filter(Boolean).join(" ")}`;
}

function remove(key: string) {
  delete drafts[key];
  if (selected.value === key) selected.value = "";
  set(key, null);
}
function clear() {
  for (const key of Object.keys(drafts)) delete drafts[key];
  selected.value = "";
  filters.value = {};
}
</script>

<template>
  <div class="summary-row">
    <slot />
    <ul v-if="applied.length > 0" class="chips" :aria-label="t('filters.applied')">
      <li v-for="[key, filter] in applied" :key="key">
        <button type="button" class="chip" @click="selected = key">{{ chipText(key, filter) }}</button>
        <button type="button" class="chip-remove" :aria-label="t('filters.remove', { column: key })" @click="remove(key)">×</button>
      </li>
    </ul>
    <button v-if="applied.length > 1" type="button" class="link" @click="clear">{{ t("filters.clear") }}</button>
  </div>
  <section v-if="props.columns.length > 0" class="filters" :aria-label="t('filters.title')">
    <div class="filter-fields">
      <label>
        <span>{{ t("filters.add") }}</span>
        <select v-model="selected">
          <option value="">{{ t("filters.pick") }}</option>
          <option v-for="c in props.columns" :key="c.key" :value="c.key">{{ c.label }}</option>
        </select>
      </label>
      <template v-if="column">
        <div :key="`${column.key}-${column.kind}`">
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
            <select
              :value="modeOf(column.key)"
              :aria-label="t('filters.mode')"
              @change="setMode(column.key, column.kind, ($event.target as HTMLSelectElement).value)"
            >
              <option value="range">{{ t("filters.range") }}</option>
              <option value="exact">{{ t("filters.exact") }}</option>
              <template v-if="column.kind === 'date'">
                <option v-for="period in DATE_PERIODS" :key="period" :value="period">{{ t(`filters.period.${period}`) }}</option>
              </template>
            </select>
            <template v-if="!draftOf(column.key).period">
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
              <select
                v-if="column.kind === 'date' && draftOf(column.key).exact && column.options.length > 0"
                v-model="draftOf(column.key).from"
                :aria-label="t('filters.textValue')"
                @change="applyBounds(column.key, column.kind)"
              >
                <!-- A date picked above selects no text here. -->
                <option value="">{{ t("filters.textValue") }}</option>
                <option v-for="option in column.options" :key="option" :value="option">{{ option }}</option>
              </select>
            </template>
          </fieldset>
        </div>
      </template>
    </div>
  </section>
</template>
