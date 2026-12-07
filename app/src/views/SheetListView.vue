<script setup lang="ts">
// One sheet as a list: every column from the header row down, with search, pages (the last page of
// 10 rows first), a check of every row against the dropdown rules (@home-finance/rules), and adding,
// editing, repeating ("Zopakovat") and deleting rows. A sheet without rules of its own (`sheet` null, see OtherSheetsView)
// gets the same list without the rule check. Nothing is cached (ADR-0001).
import {
  DEPENDENT_SHEETS,
  type DependentSheet,
  type RowIssue,
  type RowValidation,
  columnNumberToLetter,
  findColumns,
  namedRangesFor,
  normalizeHeader,
  repeatRowValues,
  validateRows,
} from "@home-finance/rules";
import { computed, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import Pager from "../components/Pager.vue";
import RowForm, { type EditTarget, type RepeatSource } from "../components/RowForm.vue";
import SessionError from "../components/SessionError.vue";
import { SheetsApiError, a1Range, deleteRow, getRangeLists, getRowFormulas, getSheetInfo, getValues, validationSource } from "../google/sheets";
import { usePagination } from "../pagination";
import { useSession } from "../session";

// `sheet`: a sheet with rules; or null with `sheetName` and `headerRowNumber` for any other sheet.
// `nested`: shown inside another page, so the title is a subheading.
const props = defineProps<{ title: string; sheet: DependentSheet | null; sheetName?: string; headerRowNumber?: number; nested?: boolean }>();
const definition = computed(() =>
  props.sheet
    ? DEPENDENT_SHEETS[props.sheet].definition
    : { sheetName: props.sheetName ?? "", headerRowNumber: props.headerRowNumber ?? 1, headers: {} as Readonly<Record<string, string>> },
);

const { t } = useI18n();
const { ready, spreadsheet, spreadsheetVersion, token, busy, error, run, withToken } = useSession();

type Row = { rowNumber: number; cells: string[] };
const headers = ref<string[]>([]);
const rows = ref<Row[]>([]);
const loaded = ref(false);
const problem = ref<string | null>(null);
const filter = ref("");
const onlyInvalid = ref(false);
const validation = ref(new Map<number, RowIssue[]>());
const sheetId = ref<number | null>(null);

const adding = ref(false);
const editing = ref<EditTarget | null>(null);
const repeating = ref<RepeatSource | null>(null);
const confirmDelete = ref<Row | null>(null);
const status = ref<string | null>(null);

const invalidCount = computed(() => [...validation.value.values()].filter((issues) => issues.length > 0).length);

const filtered = computed(() => {
  const needle = filter.value.trim().toLocaleLowerCase();
  return rows.value.filter(
    (row) =>
      (!onlyInvalid.value || (validation.value.get(row.rowNumber)?.length ?? 0) > 0) &&
      (!needle || row.cells.some((cell) => cell.toLocaleLowerCase().includes(needle))),
  );
});
const pagination = usePagination(filtered);

// Columns whose filled cells are all numbers (amounts, counts, years) are right-aligned, like in a
// spreadsheet. Dates such as "15. 4. 2026" are not numbers here.
const NUMBER = /^[-−+]?\d{1,3}(?:[\s\u00a0.,]?\d{3})*(?:[.,]\d+)?\s?(?:Kč|CZK|€|EUR|%)?$/;
const numericColumns = computed(() => {
  const numeric = new Set<number>();
  headers.value.forEach((_, c) => {
    const filled = rows.value.map((row) => (row.cells[c] ?? "").trim()).filter((cell) => cell !== "");
    if (filled.length > 0 && filled.every((cell) => NUMBER.test(cell))) numeric.add(c);
  });
  return numeric;
});
// A new search starts again at the newest matches.
watch([filter, onlyInvalid], () => pagination.goLast());

function issueText(issue: RowIssue): string {
  switch (issue.kind) {
    case "not-allowed":
      return t("validation.issue.notAllowed", { header: issue.header, value: issue.value, allowed: issue.allowed.slice(0, 8).join(", ") });
    case "missing":
      return t("validation.issue.missing", { header: issue.header });
    case "missing-parent":
      return t("validation.issue.missingParent", { header: issue.header, parent: issue.parentHeader });
    case "not-a-date":
      return t("validation.issue.notADate", { header: issue.header, value: issue.value });
    case "not-a-number":
      return t("validation.issue.notANumber", { header: issue.header, value: issue.value });
  }
}

function load() {
  if (!ready.value || !spreadsheet.value) return;
  const id = spreadsheet.value.id;
  const { sheetName, headerRowNumber } = definition.value;
  const sheet = props.sheet;
  return run(async () => {
    loaded.value = false;
    problem.value = null;
    validation.value = new Map();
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
      .map((r, i) => ({ rowNumber: headerRowNumber + 1 + i, cells: Array.from({ length: width }, (_, c) => String(r[c] ?? "")) }))
      .filter((r) => r.cells.some((cell) => cell.trim() !== ""));
    loaded.value = true;

    const info = await withToken((accessToken) => getSheetInfo(accessToken, id, sheetName, headerRowNumber + 1));
    sheetId.value = info.sheetId;
    if (!sheet) return;
    // Check every row against the lists its dropdowns use.
    const rootIndex = lookup.columns[DEPENDENT_SHEETS[sheet].rootKey]!.index;
    const source = validationSource(info.validations[rootIndex] ?? null);
    const rangeNames = namedRangesFor(sheet);
    const lists = await withToken((accessToken) => getRangeLists(accessToken, id, [...rangeNames, ...(source?.kind === "range" ? [source.range] : [])]));
    const listMap = new Map(rangeNames.map((name, i) => [name, lists[i] ?? []]));
    const rootValues = source?.kind === "list" ? source.values : source?.kind === "range" ? (lists[rangeNames.length] ?? null) : null;
    const result = validateRows(sheet, headerRow, dataRows, listMap, rootValues, headerRowNumber + 1);
    validation.value = new Map(result.ok ? result.rows.map((r: RowValidation) => [r.rowNumber, r.issues]) : []);
  });
}

function closeForms() {
  adding.value = false;
  editing.value = null;
  repeating.value = null;
  confirmDelete.value = null;
}

function startAdd() {
  closeForms();
  status.value = null;
  adding.value = true;
}

function startEdit(row: Row) {
  if (!spreadsheet.value) return;
  closeForms();
  status.value = null;
  const id = spreadsheet.value.id;
  void run(async () => {
    const formulas = await withToken((accessToken) => getRowFormulas(accessToken, id, definition.value.sheetName, row.rowNumber));
    editing.value = { rowNumber: row.rowNumber, values: [...row.cells], formulas: row.cells.map((_, i) => (formulas[i] ?? "").startsWith("=")) };
  });
}

// A new row from this one, a month later (repeatRowValues). Formula cells are read as in editing.
function startRepeat(row: Row) {
  if (!spreadsheet.value) return;
  closeForms();
  status.value = null;
  const id = spreadsheet.value.id;
  void run(async () => {
    const formulas = await withToken((accessToken) => getRowFormulas(accessToken, id, definition.value.sheetName, row.rowNumber));
    const isFormula = row.cells.map((_, i) => (formulas[i] ?? "").startsWith("="));
    repeating.value = { rowNumber: row.rowNumber, values: repeatRowValues(headers.value, row.cells, isFormula) };
  });
}

function startDelete(row: Row) {
  closeForms();
  status.value = null;
  confirmDelete.value = row;
}

function doDelete() {
  const row = confirmDelete.value;
  if (!row || !spreadsheet.value || sheetId.value === null) return;
  const id = spreadsheet.value.id;
  const targetSheetId = sheetId.value;
  void run(async () => {
    // Delete only if the row still holds what the user saw; otherwise it may be another row by now.
    const [current = []] = await withToken((accessToken) =>
      getValues(accessToken, id, a1Range(definition.value.sheetName, `A${row.rowNumber}:ZZ${row.rowNumber}`)),
    );
    const trim = (r: string[]) => {
      const copy = r.map((v) => String(v ?? "").trim());
      while (copy.length > 0 && copy[copy.length - 1] === "") copy.pop();
      return JSON.stringify(copy);
    };
    if (trim(current) !== trim(row.cells)) {
      status.value = null;
      problem.value = t("form.conflict", { row: row.rowNumber });
      confirmDelete.value = null;
      return;
    }
    await withToken((accessToken) => deleteRow(accessToken, id, targetSheetId, row.rowNumber));
    confirmDelete.value = null;
    await load();
    status.value = t("list.deleted", { row: row.rowNumber });
  });
}

function onSaved(rowNumber: number) {
  closeForms();
  void (async () => {
    await load();
    status.value = t("form.saved", { row: rowNumber });
  })();
}

// Load when signed in with a spreadsheet, and again whenever the spreadsheet changes.
watch(
  [() => token.value !== null, spreadsheetVersion, () => props.sheet, () => props.sheetName, () => props.headerRowNumber],
  () => {
    closeForms();
    status.value = null;
    filter.value = "";
    onlyInvalid.value = false;
    pagination.goLast();
    void load();
  },
  { immediate: true },
);
</script>

<template>
  <component :is="nested ? 'h3' : 'h2'">{{ title }}</component>

  <!-- Shown in every state, so a sign-out caused by an expired token says why. -->
  <SessionError v-if="!ready" :error="error" />
  <p v-if="!ready" class="hint">
    {{ t("errors.needSpreadsheet") }} <a href="#/nastaveni">{{ t("nav.settings") }}</a>
  </p>

  <template v-else>
    <div class="toolbar">
      <input v-model="filter" type="search" :placeholder="t('list.filterPlaceholder')" :aria-label="t('list.filter')" />
      <button type="button" :disabled="busy" @click="load">{{ t("common.reload") }}</button>
      <button type="button" class="primary" :disabled="busy || !loaded || adding" @click="startAdd">{{ t("form.add") }}</button>
    </div>

    <RowForm
      v-if="adding && loaded"
      :sheet="sheet"
      :sheet-name="definition.sheetName"
      :header-row-number="definition.headerRowNumber"
      :headers="headers"
      @saved="onSaved"
      @cancel="adding = false"
    />
    <RowForm
      v-if="editing && loaded"
      :key="editing.rowNumber"
      :sheet="sheet"
      :sheet-name="definition.sheetName"
      :header-row-number="definition.headerRowNumber"
      :headers="headers"
      :edit="editing"
      @saved="onSaved"
      @cancel="editing = null"
    />
    <RowForm
      v-if="repeating && loaded"
      :key="`repeat-${repeating.rowNumber}`"
      :sheet="sheet"
      :sheet-name="definition.sheetName"
      :header-row-number="definition.headerRowNumber"
      :headers="headers"
      :repeat="repeating"
      @saved="onSaved"
      @cancel="repeating = null"
    />
    <div v-if="confirmDelete" class="add-row" role="alertdialog" :aria-label="t('list.delete')">
      <p>{{ t("list.confirmDelete", { row: confirmDelete.rowNumber }) }}</p>
      <p class="hint">{{ confirmDelete.cells.filter((c) => c.trim()).join(" · ") }}</p>
      <p class="actions">
        <button type="button" class="danger" :disabled="busy" @click="doDelete">{{ t("list.delete") }}</button>
        <button type="button" :disabled="busy" @click="confirmDelete = null">{{ t("common.cancel") }}</button>
      </p>
    </div>

    <p v-if="status" class="ok" role="status">{{ status }}</p>
    <p v-if="busy" class="hint" role="status">{{ t("common.working") }}</p>
    <SessionError :error="error" />
    <p v-if="problem" class="error" role="alert">{{ problem }}</p>

    <template v-if="loaded">
      <section v-if="sheet" class="validation" :aria-label="t('validation.title')">
        <!-- The explicit space keeps "title: result" readable for screen readers too. -->
        <strong>{{ t("validation.title") }}:</strong>{{ " " }}
        <span v-if="invalidCount === 0" class="ok">{{ t("validation.ok") }}</span>
        <template v-else>
          <span class="missing">{{ t("validation.problems", invalidCount) }}</span>
          <label class="choice"><input v-model="onlyInvalid" type="checkbox" /> {{ t("validation.onlyInvalid") }}</label>
        </template>
      </section>
      <p class="hint list-count">
        <template v-if="filter.trim() || onlyInvalid">{{ t("list.shown", { shown: filtered.length, total: rows.length }) }}</template>
        <template v-else>{{ t("list.count", rows.length) }}</template>
      </p>
      <p v-if="rows.length === 0" class="hint">{{ t("list.empty") }}</p>
      <p v-else-if="filtered.length === 0" class="hint">{{ t("list.noMatch") }}</p>
      <div v-else class="table-wrap">
        <table class="sheet">
          <thead>
            <tr>
              <th scope="col">#</th>
              <th v-for="(header, i) in headers" :key="i" scope="col" :class="{ num: numericColumns.has(i) }">{{ header }}</th>
              <th v-if="sheet" scope="col">{{ t("validation.column") }}</th>
              <th scope="col" class="row-actions">{{ t("list.actions") }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="row in pagination.visible.value" :key="row.rowNumber" :class="{ invalid: (validation.get(row.rowNumber)?.length ?? 0) > 0 }">
              <td class="row-num">{{ row.rowNumber }}</td>
              <td v-for="(cell, c) in row.cells" :key="c" :class="{ num: numericColumns.has(c) }">{{ cell }}</td>
              <td v-if="sheet" class="issues">
                <span v-if="(validation.get(row.rowNumber)?.length ?? 0) === 0" class="ok" :aria-label="t('validation.rowOk')">✓</span>
                <ul v-else>
                  <li v-for="(issue, i) in validation.get(row.rowNumber)" :key="i">{{ issueText(issue) }}</li>
                </ul>
              </td>
              <td class="row-actions">
                <div>
                  <button type="button" :disabled="busy" @click="startEdit(row)">{{ t("list.edit") }}</button>
                  <button v-if="sheet" type="button" :disabled="busy" @click="startRepeat(row)">{{ t("list.repeat") }}</button>
                  <button type="button" class="ghost-danger" :disabled="busy" @click="startDelete(row)">{{ t("list.delete") }}</button>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <Pager v-if="filtered.length > 0" :pagination="pagination" :label="t('list.pager')" />
    </template>
  </template>
</template>
