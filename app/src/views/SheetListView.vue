<script setup lang="ts">
// One sheet as a list: every column from the header row down, with search, a check of every row
// against the dropdown rules (@home-finance/rules), and adding, editing and deleting rows.
// Nothing is cached (ADR-0001).
import {
  DEPENDENT_SHEETS,
  type DependentSheet,
  type RowIssue,
  type RowValidation,
  columnNumberToLetter,
  findColumns,
  namedRangesFor,
  normalizeHeader,
  validateRows,
} from "@home-finance/rules";
import { computed, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import RowForm, { type EditTarget } from "../components/RowForm.vue";
import SessionError from "../components/SessionError.vue";
import { SheetsApiError, a1Range, deleteRow, getRangeLists, getRowFormulas, getSheetInfo, getValues, validationSource } from "../google/sheets";
import { useSession } from "../session";

const props = defineProps<{ title: string; sheet: DependentSheet }>();
const definition = computed(() => DEPENDENT_SHEETS[props.sheet].definition);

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
      .map((r, i) => ({ rowNumber: headerRowNumber + 1 + i, cells: Array.from({ length: width }, (_, c) => String(r[c] ?? "")) }))
      .filter((r) => r.cells.some((cell) => cell.trim() !== ""));
    loaded.value = true;

    // Check every row against the lists its dropdowns use.
    const info = await withToken((accessToken) => getSheetInfo(accessToken, id, sheetName, headerRowNumber + 1));
    sheetId.value = info.sheetId;
    const rootIndex = lookup.columns[DEPENDENT_SHEETS[props.sheet].rootKey]!.index;
    const source = validationSource(info.validations[rootIndex] ?? null);
    const rangeNames = namedRangesFor(props.sheet);
    const lists = await withToken((accessToken) =>
      getRangeLists(accessToken, id, [...rangeNames, ...(source?.kind === "range" ? [source.range] : [])]),
    );
    const listMap = new Map(rangeNames.map((name, i) => [name, lists[i] ?? []]));
    const rootValues = source?.kind === "list" ? source.values : source?.kind === "range" ? (lists[rangeNames.length] ?? null) : null;
    const result = validateRows(props.sheet, headerRow, dataRows, listMap, rootValues, headerRowNumber + 1);
    validation.value = new Map(result.ok ? result.rows.map((r: RowValidation) => [r.rowNumber, r.issues]) : []);
  });
}

function closeForms() {
  adding.value = false;
  editing.value = null;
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
  [() => token.value !== null, spreadsheetVersion, () => props.sheet],
  () => {
    closeForms();
    status.value = null;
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
      <button type="button" :disabled="busy || !loaded || adding" @click="startAdd">{{ t("form.add") }}</button>
    </div>

    <RowForm v-if="adding && loaded" :sheet="sheet" :headers="headers" @saved="onSaved" @cancel="adding = false" />
    <RowForm v-if="editing && loaded" :key="editing.rowNumber" :sheet="sheet" :headers="headers" :edit="editing" @saved="onSaved" @cancel="editing = null" />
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
      <section class="validation" :aria-label="t('validation.title')">
        <!-- The explicit space keeps "title: result" readable for screen readers too. -->
        <strong>{{ t("validation.title") }}:</strong>{{ " " }}
        <span v-if="invalidCount === 0" class="ok">{{ t("validation.ok") }}</span>
        <template v-else>
          <span class="missing">{{ t("validation.problems", invalidCount) }}</span>
          <label class="choice"><input v-model="onlyInvalid" type="checkbox" /> {{ t("validation.onlyInvalid") }}</label>
        </template>
      </section>
      <p class="hint">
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
              <th v-for="(header, i) in headers" :key="i" scope="col">{{ header }}</th>
              <th scope="col">{{ t("validation.column") }}</th>
              <th scope="col">{{ t("list.actions") }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="row in filtered" :key="row.rowNumber" :class="{ invalid: (validation.get(row.rowNumber)?.length ?? 0) > 0 }">
              <td class="hint">{{ row.rowNumber }}</td>
              <td v-for="(cell, c) in row.cells" :key="c">{{ cell }}</td>
              <td class="issues">
                <span v-if="(validation.get(row.rowNumber)?.length ?? 0) === 0" class="ok" :aria-label="t('validation.rowOk')">✓</span>
                <ul v-else>
                  <li v-for="(issue, i) in validation.get(row.rowNumber)" :key="i">{{ issueText(issue) }}</li>
                </ul>
              </td>
              <td class="row-actions">
                <button type="button" :disabled="busy" @click="startEdit(row)">{{ t("list.edit") }}</button>
                <button type="button" :disabled="busy" @click="startDelete(row)">{{ t("list.delete") }}</button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </template>
  </template>
</template>
