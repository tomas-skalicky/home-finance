<script setup lang="ts">
// Read-only list of one sheet: every column the sheet has, from the header row down.
// The required columns are checked by header text (@home-finance/rules), so the list works with
// any column order and with extra columns. Nothing is cached (ADR-0001).
import { DEPENDENT_SHEETS, type DependentSheet, columnNumberToLetter, findColumns, normalizeHeader } from "@home-finance/rules";
import { computed, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import AddRowForm from "../components/AddRowForm.vue";
import SessionError from "../components/SessionError.vue";
import { SheetsApiError, a1Range, getValues } from "../google/sheets";
import { useSession } from "../session";

const props = defineProps<{ title: string; sheet: DependentSheet }>();
const definition = computed(() => DEPENDENT_SHEETS[props.sheet].definition);

const { t } = useI18n();
const { ready, spreadsheet, spreadsheetVersion, token, busy, error, run, withToken } = useSession();

const headers = ref<string[]>([]);
const rows = ref<string[][]>([]);
const loaded = ref(false);
const problem = ref<string | null>(null);
const filter = ref("");
const adding = ref(false);
const savedRow = ref<number | null>(null);

function onSaved(rowNumber: number) {
  adding.value = false;
  savedRow.value = rowNumber;
  void load();
}

const filtered = computed(() => {
  const needle = filter.value.trim().toLocaleLowerCase();
  if (!needle) return rows.value;
  return rows.value.filter((row) => row.some((cell) => cell.toLocaleLowerCase().includes(needle)));
});

function load() {
  if (!ready.value || !spreadsheet.value) return;
  const id = spreadsheet.value.id;
  const { sheetName, headerRowNumber } = definition.value;
  return run(async () => {
    loaded.value = false;
    problem.value = null;
    let values: string[][];
    try {
      values = await withToken((accessToken) => getValues(accessToken, id, a1Range(sheetName, `A${headerRowNumber}:ZZ`)));
    } catch (e) {
      // Sheets answers 400 for a range on a sheet that does not exist.
      if (e instanceof SheetsApiError && e.status === 400) {
        problem.value = t("list.missingSheet", { sheet: sheetName });
        return;
      }
      throw e;
    }
    const [headerRow = [], ...dataRows] = values;
    const lookup = findColumns(headerRow, definition.value.headers as Readonly<Record<string, string>>);
    if (!lookup.ok) {
      problem.value = t("list.missingHeaders", { sheet: sheetName, headers: lookup.missingHeaders.join(", ") });
      return;
    }
    const width = Math.max(headerRow.length, ...dataRows.map((r) => r.length));
    headers.value = Array.from({ length: width }, (_, i) => normalizeHeader(headerRow[i]) || columnNumberToLetter(i + 1));
    rows.value = dataRows
      .map((r) => Array.from({ length: width }, (_, i) => String(r[i] ?? "")))
      .filter((r) => r.some((cell) => cell.trim() !== ""));
    loaded.value = true;
  });
}

// Load when signed in with a spreadsheet, and again whenever the spreadsheet changes.
watch(
  [() => token.value !== null, spreadsheetVersion, () => props.sheet],
  () => {
    adding.value = false;
    savedRow.value = null;
    void load();
  },
  { immediate: true },
);
</script>

<template>
  <h2>{{ title }}</h2>

  <!-- Shown in every state, so a sign-out caused by an expired token says why. -->
  <SessionError v-if="!ready" :error="error" />
  <p v-if="!ready" class="hint">
    {{ t("errors.needSpreadsheet") }} <a href="#/nastaveni">{{ t("nav.settings") }}</a>
  </p>

  <template v-else>
    <div class="toolbar">
      <input v-model="filter" type="search" :placeholder="t('list.filterPlaceholder')" :aria-label="t('list.filter')" />
      <button type="button" :disabled="busy" @click="load">{{ t("common.reload") }}</button>
      <button type="button" :disabled="busy || !loaded || adding" @click="(adding = true), (savedRow = null)">{{ t("form.add") }}</button>
    </div>

    <AddRowForm v-if="adding && loaded" :sheet="sheet" :headers="headers" @saved="onSaved" @cancel="adding = false" />
    <p v-if="savedRow !== null" class="ok" role="status">{{ t("form.saved", { row: savedRow }) }}</p>

    <p v-if="busy" class="hint" role="status">{{ t("common.working") }}</p>
    <SessionError :error="error" />
    <p v-if="problem" class="error" role="alert">{{ problem }}</p>

    <template v-if="loaded">
      <p class="hint">
        <template v-if="filter.trim()">{{ t("list.shown", { shown: filtered.length, total: rows.length }) }}</template>
        <template v-else>{{ t("list.count", rows.length) }}</template>
      </p>
      <p v-if="rows.length === 0" class="hint">{{ t("list.empty") }}</p>
      <p v-else-if="filtered.length === 0" class="hint">{{ t("list.noMatch") }}</p>
      <div v-else class="table-wrap">
        <table class="sheet">
          <thead>
            <tr>
              <th v-for="(header, i) in headers" :key="i" scope="col">{{ header }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="(row, r) in filtered" :key="r">
              <td v-for="(cell, c) in row" :key="c">{{ cell }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </template>
  </template>
</template>
