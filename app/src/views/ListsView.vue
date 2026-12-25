<script setup lang="ts">
// The dropdown lists in "Seznamy": each list is a single-column named range (bereich__…). The owner
// picks a list and adds, renames or deletes its items, a page at a time (the last page of 10 items
// first). Only the cells of that named range change, so the other lists in the sheet stay as they
// are, and every dropdown that points at the range offers the new items at once. Adding or renaming
// writes the whole list back in alphabetical order, so a list stays sorted. A list computed by
// formulas (e.g. "=CONCAT(B2; …)") is only shown: writing it would replace the formulas with text.
// What is allowed comes from @home-finance/rules (listItemIssue, canDeleteListItem, sortListItems).
// The operations on an item are in its menu (SCN-ROW-MENU); selected items can be deleted at once
// (SCN-BULK-DELETE), as long as the list keeps one.
import { LISTS, canDeleteListItem, columnNumberToLetter, listItemIssue, sortListItems } from "@home-finance/rules";
import { computed, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { activeFilters, describeColumn, matchesFilters } from "../columnFilters";
import ColumnFilters from "../components/ColumnFilters.vue";
import Pager from "../components/Pager.vue";
import RowMenu from "../components/RowMenu.vue";
import SelectionBar from "../components/SelectionBar.vue";
import SessionError from "../components/SessionError.vue";
import { type NamedRange, SheetsApiError, a1Range, batchUpdate, getFormulas, getNamedRanges, getValues, setValues } from "../google/sheets";
import { usePagination } from "../pagination";
import { useSelection } from "../selection";
import { useStoredFilters } from "../storedFilters";
import { useReloadAfterSignIn, useSession } from "../session";

defineProps<{ title: string }>();

const { t } = useI18n();
const { ready, showData, spreadsheet, spreadsheetVersion, busy, error, run, withToken } = useSession();

// A list: its named range, with 1-based rows and column. `cells` are all cells of the range, so an
// empty cell inside it can take a new item; `items` are the filled ones.
type List = { range: NamedRange; sheetId: number; column: number; firstRow: number; lastRow: number };
type Item = { rowNumber: number; value: string };

const lists = ref<List[] | null>(null);
const chosenName = ref("");
const chosen = computed(() => lists.value?.find((l) => l.range.name === chosenName.value) ?? null);
const cells = ref<string[]>([]);
// Some cell of the chosen list holds a formula: the list is edited in the sheet, not here.
const computedList = ref(false);
const items = computed<Item[]>(() => cells.value.flatMap((value, i) => (value.trim() === "" ? [] : [{ rowNumber: (chosen.value?.firstRow ?? 0) + i, value }])));
const columnFilters = useStoredFilters(computed(() => `${spreadsheet.value?.id}.${LISTS.sheetName}.${chosenName.value}`));
// Only "Položka" has a filter.
const filterColumns = computed(() => [
  describeColumn(
    t("lists.item"),
    items.value.map((item) => item.value),
  ),
]);
const applied = computed(() => activeFilters(columnFilters.value, filterColumns.value));
const filtered = computed(() => items.value.filter((item) => matchesFilters(applied.value, () => item.value)));
const pagination = usePagination(filtered);
const selection = useSelection(
  computed(() => filtered.value.map((item) => item.rowNumber)),
  computed(() => pagination.visible.value.map((item) => item.rowNumber)),
);
watch(columnFilters, () => pagination.goLast());

const problem = ref<string | null>(null);
const status = ref<string | null>(null);
const newItem = ref("");
const newItemError = ref<string | null>(null);
const renaming = ref<{ item: Item; value: string; error: string | null } | null>(null);
const confirmDelete = ref<Item | null>(null);
// The selected items to delete, while their deletion awaits confirmation.
const confirmBulk = ref<Item[] | null>(null);

const values = () => items.value.map((i) => i.value);
const rangeAddress = (list: List) =>
  a1Range(LISTS.sheetName, `${columnNumberToLetter(list.column)}${list.firstRow}:${columnNumberToLetter(list.column)}${list.lastRow}`);

function issueText(issue: "empty" | "duplicate", value: string): string {
  return issue === "empty" ? t("lists.empty") : t("lists.duplicate", { item: value.trim() });
}

async function readCells(list: List): Promise<{ cells: string[]; hasFormula: boolean }> {
  const id = spreadsheet.value!.id;
  const [rows, formulas] = await withToken((accessToken) =>
    Promise.all([getValues(accessToken, id, rangeAddress(list)), getFormulas(accessToken, id, rangeAddress(list))]),
  );
  return {
    cells: Array.from({ length: list.lastRow - list.firstRow + 1 }, (_, i) => String(rows[i]?.[0] ?? "")),
    hasFormula: formulas.some((row) => (row[0] ?? "").startsWith("=")),
  };
}

const stale = useReloadAfterSignIn(() => load());

function load(keepStatus = false) {
  stale.value = true;
  if (!ready.value || !spreadsheet.value) return;
  const id = spreadsheet.value.id;
  return run(async () => {
    problem.value = null;
    if (!keepStatus) status.value = null;
    // Row numbers may name other items once loaded again.
    selection.clear();
    const { sheets, namedRanges } = await withToken((accessToken) => getNamedRanges(accessToken, id));
    const sheet = sheets.find((s) => s.title === LISTS.sheetName);
    if (!sheet) {
      lists.value = [];
      problem.value = t("list.missingSheet", { sheet: LISTS.sheetName });
      return;
    }
    // Single-column ranges with a known end; the API leaves out start indexes that are 0.
    lists.value = namedRanges
      .filter((r) => (r.range.sheetId ?? 0) === sheet.sheetId && r.range.endRowIndex !== undefined && r.range.endColumnIndex !== undefined)
      .filter((r) => r.range.endColumnIndex! - (r.range.startColumnIndex ?? 0) === 1)
      .map((r) => ({
        range: r,
        sheetId: sheet.sheetId,
        column: (r.range.startColumnIndex ?? 0) + 1,
        firstRow: (r.range.startRowIndex ?? 0) + 1,
        lastRow: r.range.endRowIndex!,
      }))
      .sort((a, b) => a.range.name.localeCompare(b.range.name));
    if (!chosen.value) chosenName.value = lists.value[0]?.range.name ?? "";
    const read = chosen.value ? await readCells(chosen.value) : { cells: [], hasFormula: false };
    cells.value = read.cells;
    computedList.value = read.hasFormula;
    stale.value = !ready.value;
  });
}

// Writes the items into the list's range in alphabetical order, from its first cell; the cells
// left over are emptied. RAW: an item is text, also when it looks like a number or a date.
async function writeSorted(list: List, items: string[]) {
  const sorted = sortListItems(items);
  const rows = Array.from({ length: list.lastRow - list.firstRow + 1 }, (_, i) => [sorted[i] ?? ""]);
  await withToken((accessToken) => setValues(accessToken, spreadsheet.value!.id, rangeAddress(list), rows));
}

// Runs a change only if the list still holds what the owner saw; otherwise asks to reload.
function change(action: (list: List) => Promise<string>) {
  const list = chosen.value;
  if (!list) return;
  const seen = [...cells.value];
  void run(async () => {
    status.value = null;
    try {
      const current = await readCells(list);
      if (current.hasFormula) {
        computedList.value = true;
        problem.value = t("lists.computed");
        return;
      }
      if (JSON.stringify(current.cells.map((c) => c.trim())) !== JSON.stringify(seen.map((c) => c.trim()))) {
        problem.value = t("lists.conflict");
        return;
      }
      const done = await action(list);
      renaming.value = null;
      confirmDelete.value = null;
      confirmBulk.value = null;
      newItem.value = "";
      await load(true);
      status.value = done;
    } catch (e) {
      if (e instanceof SheetsApiError && e.status === 400) {
        problem.value = t("lists.conflict");
        return;
      }
      throw e;
    }
  });
}

function add() {
  const value = newItem.value.trim();
  const issue = listItemIssue(values(), value);
  newItemError.value = issue ? issueText(issue, value) : null;
  if (issue) return;
  change(async (list) => {
    const id = spreadsheet.value!.id;
    // The range grows by one cell when it has no empty cell left, pushing only the cells below it
    // in this column down.
    let target = list;
    if (values().length >= cells.value.length) {
      const cell = {
        sheetId: list.sheetId,
        startRowIndex: list.lastRow,
        endRowIndex: list.lastRow + 1,
        startColumnIndex: list.column - 1,
        endColumnIndex: list.column,
      };
      await withToken((accessToken) =>
        batchUpdate(accessToken, id, [
          { insertRange: { range: cell, shiftDimension: "ROWS" } },
          {
            updateNamedRange: {
              namedRange: {
                namedRangeId: list.range.namedRangeId,
                name: list.range.name,
                range: { ...list.range.range, sheetId: list.sheetId, endRowIndex: list.lastRow + 1 },
              },
              fields: "range",
            },
          },
        ]),
      );
      target = { ...list, lastRow: list.lastRow + 1 };
    }
    await writeSorted(target, [...values(), value]);
    return t("lists.added", { item: value });
  });
}

function startRename(item: Item) {
  confirmDelete.value = null;
  confirmBulk.value = null;
  status.value = null;
  renaming.value = { item, value: item.value, error: null };
}

function rename() {
  const state = renaming.value;
  if (!state) return;
  const value = state.value.trim();
  const issue = listItemIssue(
    values(),
    value,
    items.value.findIndex((i) => i.rowNumber === state.item.rowNumber),
  );
  state.error = issue ? issueText(issue, value) : null;
  if (issue) return;
  change(async (list) => {
    await writeSorted(
      list,
      items.value.map((i) => (i.rowNumber === state.item.rowNumber ? value : i.value)),
    );
    return t("lists.renamed", { old: state.item.value, item: value });
  });
}

function startDelete(item: Item) {
  renaming.value = null;
  status.value = null;
  confirmBulk.value = null;
  problem.value = canDeleteListItem(values()) ? null : t("lists.lastItem");
  confirmDelete.value = problem.value ? null : item;
}

function startBulkDelete() {
  renaming.value = null;
  confirmDelete.value = null;
  status.value = null;
  const chosen = new Set(selection.keys.value);
  // The list keeps at least one item.
  problem.value = items.value.some((item) => !chosen.has(item.rowNumber)) ? null : t("lists.lastItem");
  confirmBulk.value = problem.value ? null : items.value.filter((item) => chosen.has(item.rowNumber));
}

// Deletes the selected cells in one request, from the bottom up; the cells below each move up.
function removeSelected() {
  const chosen = confirmBulk.value;
  if (!chosen || chosen.length === 0) return;
  change(async (list) => {
    const requests = [...chosen]
      .sort((a, b) => b.rowNumber - a.rowNumber)
      .map((item) => ({
        deleteRange: {
          range: {
            sheetId: list.sheetId,
            startRowIndex: item.rowNumber - 1,
            endRowIndex: item.rowNumber,
            startColumnIndex: list.column - 1,
            endColumnIndex: list.column,
          },
          shiftDimension: "ROWS",
        },
      }));
    await withToken((accessToken) => batchUpdate(accessToken, spreadsheet.value!.id, requests));
    return t("lists.bulkDeleted", { items: chosen.map((item) => `„${item.value}“`).join(", ") });
  });
}

function remove() {
  const item = confirmDelete.value;
  if (!item) return;
  change(async (list) => {
    // The cells below move up in this column only; Sheets shrinks the named range by the cell.
    const cell = {
      sheetId: list.sheetId,
      startRowIndex: item.rowNumber - 1,
      endRowIndex: item.rowNumber,
      startColumnIndex: list.column - 1,
      endColumnIndex: list.column,
    };
    await withToken((accessToken) => batchUpdate(accessToken, spreadsheet.value!.id, [{ deleteRange: { range: cell, shiftDimension: "ROWS" } }]));
    return t("lists.deleted", { item: item.value });
  });
}

function choose() {
  renaming.value = null;
  confirmDelete.value = null;
  confirmBulk.value = null;
  newItemError.value = null;
  pagination.goLast();
  // Not signed in, the chosen list cannot be read: do not show the previous one under its name.
  if (!ready.value) cells.value = [];
  void load();
}

watch(
  spreadsheetVersion,
  () => {
    chosenName.value = "";
    choose();
  },
  { immediate: true },
);
</script>

<template>
  <h2>{{ title }}</h2>

  <SessionError v-if="!showData" :error="error" />
  <p v-if="!showData" class="hint">
    {{ t("errors.needSpreadsheet") }} <a href="#/nastaveni">{{ t("nav.settings") }}</a>
  </p>

  <template v-else>
    <p class="hint">{{ t("lists.intro") }}</p>
    <div class="toolbar">
      <label class="choice">
        {{ t("lists.choose") }}
        <select v-model="chosenName" :disabled="busy || !lists?.length" @change="choose">
          <option v-for="list in lists ?? []" :key="list.range.name" :value="list.range.name">{{ list.range.name }}</option>
        </select>
      </label>
      <button type="button" :disabled="busy" @click="load()">{{ t("common.reload") }}</button>
    </div>

    <p v-if="status" class="ok" role="status">{{ status }}</p>
    <p v-if="busy" class="hint" role="status">{{ t("common.working") }}</p>
    <SessionError :error="error" />
    <p v-if="problem" class="error" role="alert">{{ problem }}</p>
    <p v-if="lists !== null && lists.length === 0 && !problem" class="hint">{{ t("lists.none") }}</p>

    <template v-if="chosen">
      <p v-if="computedList" class="hint">{{ t("lists.computed") }}</p>
      <form v-else class="add-row" novalidate @submit.prevent="add">
        <div class="fields">
          <label>
            <span>{{ t("lists.newItem") }}</span>
            <input v-model="newItem" type="text" :disabled="busy" :aria-invalid="newItemError ? 'true' : undefined" />
            <small v-if="newItemError" class="error">{{ newItemError }}</small>
          </label>
        </div>
        <p class="actions">
          <button type="submit" :disabled="busy">{{ t("lists.add") }}</button>
        </p>
      </form>

      <div v-if="confirmDelete" class="add-row" role="alertdialog" :aria-label="t('list.delete')">
        <p>{{ t("lists.confirmDelete", { item: confirmDelete.value }) }}</p>
        <p class="actions">
          <button type="button" class="danger" :disabled="busy" @click="remove">{{ t("list.delete") }}</button>
          <button type="button" :disabled="busy" @click="confirmDelete = null">{{ t("common.cancel") }}</button>
        </p>
      </div>

      <div v-if="confirmBulk" class="add-row" role="alertdialog" :aria-label="t('selection.delete', { n: confirmBulk.length })">
        <p>{{ t("lists.confirmBulkDelete", { n: confirmBulk.length }) }}</p>
        <ul class="hint bulk-list">
          <li v-for="item in confirmBulk" :key="item.rowNumber">{{ item.value }}</li>
        </ul>
        <p class="actions">
          <button type="button" class="danger" :disabled="busy" @click="removeSelected">{{ t("list.delete") }}</button>
          <button type="button" :disabled="busy" @click="confirmBulk = null">{{ t("common.cancel") }}</button>
        </p>
      </div>

      <ColumnFilters v-if="items.length > 0" :key="chosenName" v-model="columnFilters" :columns="filterColumns" />
      <p class="hint list-count">
        {{ applied.length > 0 ? t("list.shown", { shown: filtered.length, total: items.length }) : t("lists.count", items.length) }}
      </p>
      <SelectionBar v-if="!computedList" :count="selection.count.value" :busy="busy" @delete="startBulkDelete" @clear="selection.clear()" />
      <p v-if="items.length > 0 && filtered.length === 0" class="hint">{{ t("list.noMatch") }}</p>
      <div v-if="filtered.length > 0" class="table-wrap">
        <table class="sheet">
          <thead>
            <tr>
              <th scope="col" class="row-num">
                <input
                  v-if="!computedList"
                  type="checkbox"
                  :checked="selection.allVisible.value"
                  :indeterminate="selection.someVisible.value"
                  :disabled="busy"
                  :aria-label="t('lists.selectPage')"
                  @change="selection.toggleVisible()"
                />#
              </th>
              <th scope="col">{{ t("lists.item") }}</th>
              <th v-if="!computedList" scope="col" class="row-actions">{{ t("list.actions") }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="item in pagination.visible.value" :key="item.rowNumber">
              <td class="row-num">
                <input
                  v-if="!computedList"
                  type="checkbox"
                  :checked="selection.isSelected(item.rowNumber)"
                  :disabled="busy"
                  :aria-label="t('lists.select', { item: item.value })"
                  @change="selection.toggle(item.rowNumber)"
                />{{ item.rowNumber }}
              </td>
              <td>
                <form v-if="renaming?.item.rowNumber === item.rowNumber" class="rename" novalidate @submit.prevent="rename">
                  <input v-model="renaming.value" type="text" :aria-label="t('lists.rename')" :aria-invalid="renaming.error ? 'true' : undefined" />
                  <button type="submit" :disabled="busy">{{ t("common.save") }}</button>
                  <button type="button" :disabled="busy" @click="renaming = null">{{ t("common.cancel") }}</button>
                  <small v-if="renaming.error" class="error">{{ renaming.error }}</small>
                  <small v-else class="hint">{{ t("lists.renameHint") }}</small>
                </form>
                <template v-else>{{ item.value }}</template>
              </td>
              <td v-if="!computedList" class="row-actions">
                <div>
                  <RowMenu :label="t('lists.menu', { item: item.value })" :disabled="busy">
                    <button type="button" role="menuitem" @click="startRename(item)">{{ t("lists.rename") }}</button>
                    <button type="button" role="menuitem" class="ghost-danger" @click="startDelete(item)">{{ t("list.delete") }}</button>
                  </RowMenu>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <Pager v-if="filtered.length > 0" :pagination="pagination" :label="t('lists.pager')" />
    </template>
  </template>
</template>
