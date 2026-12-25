<script setup lang="ts">
// One sheet as a list: every column from the header row down, with search, pages (the last page of
// 10 rows first), a check of every row against the dropdown rules (@home-finance/rules), and adding,
// editing, repeating ("Zopakovat") and deleting rows. A sheet without rules of its own (`sheet` null, see OtherSheetsView)
// gets the same list without the rule check. Rows of "Pohledávky a závazky" also have "Uhrazeno"
// (the payment goes into "Příjmy a výdaje") and "Uložit jako šablonu" (SCN-TEMPLATE-SAVE). Nothing is cached (ADR-0001).
// Rows of a sheet with a property column have the property's colour (SCN-PROPERTY-COLOUR). The
// operations on a row are in its menu (SCN-ROW-MENU); selected rows can be deleted at once
// (SCN-BULK-DELETE).
import {
  type SavedTemplate,
  DEPENDENT_SHEETS,
  DUE_DATE_EXCEPTIONS,
  type DependentSheet,
  INCOME_EXPENSES,
  type RecordedItem,
  type Template,
  TEMPLATES,
  type RowIssue,
  type RowValidation,
  columnNumberToLetter,
  sheetDate,
  detectExtraColumns,
  detectPropertyColumn,
  detectPaymentDateColumn,
  findColumns,
  guessPaymentMapping,
  namedRangesFor,
  normalizeHeader,
  parseDate,
  paidRowCells,
  paymentAmountOf,
  amountDue,
  amountText,
  formatAmountCs,
  lastPaymentAccount,
  paymentRowValues,
  readItems,
  repeatRowValues,
  paymentValuesOf,
  templateFromItem,
  itemLabel,
  propertiesOf,
  templateOf,
  validateRows,
} from "@home-finance/rules";
import { computed, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { activeFilters, describeColumn, matchesFilters, tableWidth } from "../columnFilters";
import ColumnFilters from "../components/ColumnFilters.vue";
import Pager from "../components/Pager.vue";
import RowMenu from "../components/RowMenu.vue";
import SelectionBar from "../components/SelectionBar.vue";
import RowForm, { type EditTarget, type Prefill, type RepeatSource } from "../components/RowForm.vue";
import SessionError from "../components/SessionError.vue";
import TemplateForm from "../components/TemplateForm.vue";
import {
  SheetsApiError,
  a1Range,
  deleteRow,
  deleteRows,
  getRangeLists,
  getRowFormulas,
  getSheetInfo,
  getValues,
  updateCells,
  validationSource,
} from "../google/sheets";
import { approveDueException, loadDueExceptions } from "../dueExceptions";
import { usePagination } from "../pagination";
import { useSelection } from "../selection";
import { knownProperties, loadProperties, propertyColumnByValues, propertyClass, propertyStyle, rememberProperties } from "../propertyColours";
import { useStoredFilters } from "../storedFilters";
import { useReloadAfterSignIn, useSession } from "../session";
import { type SavedTemplates, loadItems, loadPayments, loadTemplateLists, loadTemplates, saveTemplate, updateTemplate } from "../templates/templatesData";

// `sheet`: a sheet with rules; or null with `sheetName` and `headerRowNumber` for any other sheet.
// `nested`: shown inside another page, so the title is a subheading.
const props = defineProps<{ title: string; sheet: DependentSheet | null; sheetName?: string; headerRowNumber?: number; nested?: boolean }>();
const definition = computed(() =>
  props.sheet
    ? DEPENDENT_SHEETS[props.sheet].definition
    : { sheetName: props.sheetName ?? "", headerRowNumber: props.headerRowNumber ?? 1, headers: {} as Readonly<Record<string, string>> },
);

const { t } = useI18n();
const { ready, showData, spreadsheet, spreadsheetVersion, busy, error, run, withToken } = useSession();

type Row = { rowNumber: number; cells: string[] };
const headers = ref<string[]>([]);
// The header texts themselves ("" without a header), for the row form, which leaves such columns out.
const headerTexts = ref<string[]>([]);
const rows = ref<Row[]>([]);
const loaded = ref(false);
const problem = ref<string | null>(null);
const filter = ref("");
const columnFilters = useStoredFilters(computed(() => `${spreadsheet.value?.id}.${definition.value.sheetName}`));
// The columns of the records' table; what stands right of it is not part of any record.
const width = ref(0);
const onlyInvalid = ref(false);
const validation = ref(new Map<number, RowIssue[]>());
const sheetId = ref<number | null>(null);

const adding = ref(false);
const editing = ref<EditTarget | null>(null);
const repeating = ref<RepeatSource | null>(null);
const confirmDelete = ref<Row | null>(null);
// The selected rows to delete, in the order of the list, while their deletion awaits confirmation.
const confirmBulk = ref<Row[] | null>(null);
const status = ref<string | null>(null);
// A payment written into "Příjmy a výdaje" whose receivable or liability is not marked: shown until the
// next action, also after loading, so the owner does not enter the payment again.
const unmarked = ref<string | null>(null);
// "Uhrazeno": the receivable or liability being paid, and the "Příjmy a výdaje" form for its payment.
const paying = ref<{ row: Row; headers: string[]; prefill: Prefill; saved: SavedTemplates; template: SavedTemplate | null } | null>(null);
// "Uložit jako šablonu": the template made from a row, with what the form needs.
const templating = ref<{ initial: Template; saved: SavedTemplates; lists: Map<string, string[]>; properties: string[] } | null>(null);

// The rows of "Pohledávky a závazky" carry a recurring item: those get "Uhrazeno" and "Uložit jako šablonu".
const itemsSheet = computed(() => props.sheet === "receivablesPayables");
const paidColumn = computed(() => (itemsSheet.value ? detectExtraColumns(headers.value).paid : null));
const itemOf = (row: Row): RecordedItem | null => {
  const result = readItems(headers.value, [row.cells], row.rowNumber);
  return result.ok ? (result.items[0] ?? null) : null;
};
// Also on a partly paid row, for the rest.
const canPay = (row: Row) => paidColumn.value !== null && itemOf(row)?.paid === false;

// The property (or group of properties) a row concerns, for its colour: the column with a property
// header, or else the one whose values are known properties ("Název" on "Zásoby a majetek").
const propertyColumn = computed(() => {
  const column = detectPropertyColumn(headerTexts.value);
  if (column !== null) return column < width.value ? column : null;
  return propertyColumnByValues(
    rows.value.map((row) => row.cells),
    width.value,
    knownProperties.value,
  );
});
const propertyOf = (row: Row) => (propertyColumn.value === null ? "" : row.cells[propertyColumn.value]!.trim());

const invalidCount = computed(() => [...validation.value.values()].filter((issues) => issues.length > 0).length);

// Columns of the table with a value in some row; empty ones are not shown (SCN-LIST-COLUMNS).
const shownColumns = computed(() => Array.from({ length: width.value }, (_, c) => c).filter((c) => rows.value.some((row) => row.cells[c]!.trim() !== "")));
const columnLabel = (c: number) => {
  const header = headers.value[c]!;
  // Two columns of one name (income and expense amounts) are told apart by their letter.
  return shownColumns.value.filter((other) => headers.value[other] === header).length > 1 ? `${header} (${columnNumberToLetter(c + 1)})` : header;
};
const columnIndex = computed(() => new Map(shownColumns.value.map((c) => [columnLabel(c), c])));
const filterColumns = computed(() =>
  shownColumns.value.map((c) =>
    describeColumn(
      columnLabel(c),
      rows.value.map((row) => row.cells[c]!),
      headers.value[c],
    ),
  ),
);
const applied = computed(() => activeFilters(columnFilters.value, filterColumns.value));
const filtering = computed(() => filter.value.trim() !== "" || onlyInvalid.value || applied.value.length > 0);

const filtered = computed(() => {
  const needle = filter.value.trim().toLocaleLowerCase();
  return rows.value.filter(
    (row) =>
      (!onlyInvalid.value || (validation.value.get(row.rowNumber)?.length ?? 0) > 0) &&
      (!needle || shownColumns.value.some((c) => row.cells[c]!.toLocaleLowerCase().includes(needle))) &&
      matchesFilters(applied.value, (key) => row.cells[columnIndex.value.get(key)!] ?? ""),
  );
});
const pagination = usePagination(filtered);
const selection = useSelection(
  computed(() => filtered.value.map((row) => row.rowNumber)),
  computed(() => pagination.visible.value.map((row) => row.rowNumber)),
);
// A row's values in one line, for the confirmation of a deletion.
const rowSummary = (row: Row) =>
  row.cells
    .slice(0, width.value)
    .filter((c) => c.trim())
    .join(" · ");
const samples = computed(() => rows.value.map((row) => row.cells));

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
watch([filter, onlyInvalid, columnFilters], () => pagination.goLast());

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

// Loading takes the row forms off the page, so an open form is kept instead; saving it loads the list.
const stale = useReloadAfterSignIn(
  load,
  () => adding.value || [editing, repeating, paying, templating, confirmDelete, confirmBulk].some((form) => form.value !== null),
);

function load() {
  stale.value = true;
  if (!ready.value || !spreadsheet.value) return;
  const id = spreadsheet.value.id;
  const { sheetName, headerRowNumber } = definition.value;
  const sheet = props.sheet;
  return run(async () => {
    loaded.value = false;
    problem.value = null;
    validation.value = new Map();
    // Row numbers may name other rows once loaded again.
    selection.clear();
    // The colours of all properties, read alongside, so they do not change once the rows are shown.
    const properties = loadProperties(withToken, id);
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
    const sheetWidth = Math.max(headerRow.length, ...dataRows.map((r) => r.length));
    const texts = Array.from({ length: sheetWidth }, (_, i) => normalizeHeader(headerRow[i]));
    width.value = tableWidth(texts, dataRows);
    // Without a header the row form leaves a column out, so nothing beyond the table is edited.
    headerTexts.value = texts.map((text, i) => (i < width.value ? text : ""));
    headers.value = headerTexts.value.map((text, i) => text || columnNumberToLetter(i + 1));
    rows.value = dataRows
      .map((r, i) => ({ rowNumber: headerRowNumber + 1 + i, cells: Array.from({ length: sheetWidth }, (_, c) => String(r[c] ?? "")) }))
      .filter((r) => r.cells.slice(0, width.value).some((cell) => cell.trim() !== ""));
    await properties;
    rememberProperties(rows.value.map(propertyOf));
    loaded.value = true;

    const info = await withToken((accessToken) => getSheetInfo(accessToken, id, sheetName, headerRowNumber + 1));
    sheetId.value = info.sheetId;
    if (!sheet) {
      stale.value = !ready.value;
      return;
    }
    // Check every row against the lists its dropdowns use.
    const rootIndex = lookup.columns[DEPENDENT_SHEETS[sheet].rootKey]!.index;
    const source = validationSource(info.validations[rootIndex] ?? null);
    const rangeNames = namedRangesFor(sheet);
    const lists = await withToken((accessToken) => getRangeLists(accessToken, id, [...rangeNames, ...(source?.kind === "range" ? [source.range] : [])]));
    const listMap = new Map(rangeNames.map((name, i) => [name, lists[i] ?? []]));
    const rootValues = source?.kind === "list" ? source.values : source?.kind === "range" ? (lists[rangeNames.length] ?? null) : null;
    const exceptions = sheet === "receivablesPayables" ? await loadDueExceptions(withToken, id) : [];
    const result = validateRows(sheet, headerRow, dataRows, listMap, rootValues, headerRowNumber + 1, exceptions);
    validation.value = new Map(result.ok ? result.rows.map((r: RowValidation) => [r.rowNumber, r.issues]) : []);
    stale.value = !ready.value;
  });
}

// Whether a row read again still holds what was shown (trailing empty cells aside).
function sameRow(a: readonly string[], b: readonly string[]) {
  const trim = (r: readonly string[]) => {
    const copy = r.map((v) => String(v ?? "").trim());
    while (copy.length > 0 && copy[copy.length - 1] === "") copy.pop();
    return JSON.stringify(copy);
  };
  return trim(a) === trim(b);
}

function closeForms() {
  adding.value = false;
  editing.value = null;
  repeating.value = null;
  confirmDelete.value = null;
  confirmBulk.value = null;
  paying.value = null;
  templating.value = null;
  unmarked.value = null;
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

// "Uhrazeno": opens the add form of "Příjmy a výdaje" prefilled with the payment (paymentRowValues):
// today's date, the amount due, and the income or expense side from the item's template, or guessed
// from the lists without one. Saving it also writes the payment to this row (onPaid).
function startPay(row: Row) {
  const item = itemOf(row);
  if (!spreadsheet.value || !item) return;
  closeForms();
  status.value = null;
  const id = spreadsheet.value.id;
  void run(async () => {
    const { sheetName } = INCOME_EXPENSES;
    const payments = await loadPayments(withToken, id);
    const saved = await loadTemplates(withToken, id);
    const template = templateOf(item, saved.templates);
    const mapping = template ?? guessPaymentMapping(item.itemType, item.itemSubtype, await loadTemplateLists(withToken, id));
    const all = await loadItems(withToken, id);
    const account = template?.account || lastPaymentAccount(payments.header, payments.rows, "items" in all ? all.items : [], item);
    paying.value = {
      row,
      headers: payments.header,
      saved,
      template,
      prefill: {
        title: t("pay.title", { row: row.rowNumber }),
        hint: t("pay.hint", { sheet: sheetName }),
        values: paymentRowValues(payments.header, item, mapping, parseDate(new Date())!, account),
        payment: { amount: amountText(amountDue(item)) },
      },
    };
  });
}

// After the payment row is saved: the paid column of the receivable gets the payment's date, if
// the row still holds what was shown.
function onPaid(incomeRowNumber: number, values: string[], dropdownsSet: boolean) {
  const target = paying.value;
  if (!target || !spreadsheet.value || paidColumn.value === null) return;
  const id = spreadsheet.value.id;
  const dateIndex = detectPaymentDateColumn(target.headers);
  const paidOn = (dateIndex === null ? "" : values[dateIndex]) || sheetDate(parseDate(new Date())!);
  closeForms();
  // The row may be written before the sign-in expires.
  stale.value = true;
  void run(async () => {
    // Until the row is marked, any error leaves a payment without its receivable or liability.
    unmarked.value = t("pay.unmarked", { row: target.row.rowNumber, incomeRow: incomeRowNumber });
    const [current = []] = await withToken((accessToken) =>
      getValues(accessToken, id, a1Range(definition.value.sheetName, `A${target.row.rowNumber}:ZZ${target.row.rowNumber}`)),
    );
    if (!sameRow(current, target.row.cells)) {
      unmarked.value = t("pay.conflict", { row: target.row.rowNumber, incomeRow: incomeRowNumber });
      await load();
      return;
    }
    const formulas = await withToken((accessToken) => getRowFormulas(accessToken, id, definition.value.sheetName, target.row.rowNumber));
    const isFormula = headers.value.map((_, i) => (formulas[i] ?? "").startsWith("="));
    const cells = paidRowCells(headers.value, target.row.cells, paidOn, paymentAmountOf(target.headers, values), isFormula).map(({ index, value }) => ({
      range: a1Range(definition.value.sheetName, `${columnNumberToLetter(index + 1)}${target.row.rowNumber}`),
      value,
    }));
    await withToken((accessToken) => updateCells(accessToken, id, cells));
    unmarked.value = null;
    // The template remembers the account used, for the next payment. Only a convenience: when it
    // fails, the payment is complete all the same.
    const account = values[target.headers.indexOf("Banka / Interní doklad / Pokladna")] ?? "";
    const { template, saved } = target;
    if (template && account && account !== template.account) {
      await updateTemplate(withToken, id, saved.header, template, { ...template, account }).catch(() => {});
    }
    await load();
    // Read from the sheet again, as the shortfall may be a formula.
    const paidRow = rows.value.find((row) => row.rowNumber === target.row.rowNumber);
    const remaining = paidRow && itemOf(paidRow)?.remaining;
    const params = { row: target.row.rowNumber, incomeRow: incomeRowNumber, date: paidOn };
    status.value = remaining === undefined ? t("pay.done", params) : t("pay.donePartly", { ...params, remaining: formatAmountCs(remaining) });
    if (!dropdownsSet) warnOfDropdowns(INCOME_EXPENSES.sheetName, incomeRowNumber);
  });
}

// "Uložit jako šablonu": a template from this row and the item's earlier rows (templateFromItem),
// opened in the template form; saved into "Opakované položky". The payment side and the account
// come from the row of "Příjmy a výdaje" with the same document number (paymentValuesOf), the rest
// of the payment side is guessed from the lists.
function startTemplate(row: Row) {
  const item = itemOf(row);
  if (!spreadsheet.value || !item) return;
  closeForms();
  status.value = null;
  const id = spreadsheet.value.id;
  void run(async () => {
    const saved = await loadTemplates(withToken, id);
    if (saved.missingHeaders.length > 0) {
      problem.value = t("templates.missingHeaders", { headers: saved.missingHeaders.join(", ") });
      return;
    }
    const existing = templateOf(item, saved.templates);
    if (existing) {
      status.value = t("templates.exists", { counterparty: item.counterparty, type: itemLabel(item), sheet: TEMPLATES.sheetName });
      return;
    }
    const lists = await loadTemplateLists(withToken, id);
    const all = await loadItems(withToken, id);
    const items = "items" in all ? all.items : [item];
    const payments = await loadPayments(withToken, id);
    const mapping = { ...guessPaymentMapping(item.itemType, item.itemSubtype, lists), ...paymentValuesOf(payments.header, payments.rows, item.documentNumber) };
    templating.value = {
      initial: templateFromItem(item, items, mapping),
      saved,
      lists,
      properties: propertiesOf(items),
    };
  });
}

function onTemplateSave(template: Template) {
  const target = templating.value;
  if (!target || !spreadsheet.value) return;
  const id = spreadsheet.value.id;
  void run(async () => {
    await saveTemplate(withToken, id, target.saved.header, template);
    closeForms();
    status.value = t("templates.savedFromRow", { counterparty: template.counterparty, sheet: TEMPLATES.sheetName });
  });
}

// Approves a due date that is not a date, for this document number (SCN-DUE-EXCEPTION).
function approve(issue: RowIssue) {
  if (issue.kind !== "not-a-date" || !spreadsheet.value) return;
  const id = spreadsheet.value.id;
  const exception = { documentNumber: issue.documentNumber, dueDate: issue.value };
  closeForms();
  status.value = null;
  void run(async () => {
    if (!(await approveDueException(withToken, id, exception))) {
      problem.value = t("list.missingHeaders", {
        sheet: DUE_DATE_EXCEPTIONS.sheetName,
        headers: Object.values(DUE_DATE_EXCEPTIONS.headers).join(", "),
      });
      return;
    }
    await load();
    // Nothing left to show: back to all rows.
    if (invalidCount.value === 0) onlyInvalid.value = false;
    status.value = t("validation.approved", { document: exception.documentNumber, value: exception.dueDate });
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
    if (!sameRow(current, row.cells)) {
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

function startBulkDelete() {
  closeForms();
  status.value = null;
  const chosen = new Set(selection.keys.value);
  confirmBulk.value = rows.value.filter((row) => chosen.has(row.rowNumber));
}

// Deletes the selected rows in one request, only if every one of them still holds what the user
// saw; otherwise nothing is deleted and the list is loaded again.
function doBulkDelete() {
  const chosen = confirmBulk.value;
  if (!chosen || chosen.length === 0 || !spreadsheet.value || sheetId.value === null) return;
  const id = spreadsheet.value.id;
  const targetSheetId = sheetId.value;
  const numbers = chosen.map((row) => row.rowNumber);
  const first = Math.min(...numbers);
  const last = Math.max(...numbers);
  void run(async () => {
    const current = await withToken((accessToken) => getValues(accessToken, id, a1Range(definition.value.sheetName, `A${first}:ZZ${last}`)));
    const changed = chosen.filter((row) => !sameRow(current[row.rowNumber - first] ?? [], row.cells)).map((row) => row.rowNumber);
    confirmBulk.value = null;
    if (changed.length > 0) {
      await load();
      problem.value = t("list.bulkConflict", { rows: changed.join(", ") });
      return;
    }
    await withToken((accessToken) => deleteRows(accessToken, id, targetSheetId, numbers));
    await load();
    status.value = t("list.bulkDeleted", { rows: numbers.join(", ") });
  });
}

// The row is saved, only its dependent dropdowns are missing; called after loading, which clears `problem`.
function warnOfDropdowns(sheet: string, row: number) {
  problem.value = t("form.noDropdowns", { sheet, row });
}

function onSaved(rowNumber: number, _values: string[], dropdownsSet: boolean) {
  closeForms();
  void (async () => {
    await load();
    status.value = t("form.saved", { row: rowNumber });
    if (!dropdownsSet) warnOfDropdowns(definition.value.sheetName, rowNumber);
  })();
}

// Load the list when the page opens, and again whenever the spreadsheet or the sheet changes.
watch(
  [spreadsheetVersion, () => props.sheet, () => props.sheetName, () => props.headerRowNumber],
  () => {
    closeForms();
    status.value = null;
    filter.value = "";
    onlyInvalid.value = false;
    pagination.goLast();
    // Also when nothing can be read: the rows shown are of another sheet or header row.
    loaded.value = false;
    void load();
  },
  { immediate: true },
);
</script>

<template>
  <component :is="nested ? 'h3' : 'h2'">{{ title }}</component>

  <!-- Shown in every state, so a sign-out caused by an expired token says why. -->
  <SessionError v-if="!showData" :error="error" />
  <p v-if="!showData" class="hint">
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
      :headers="headerTexts"
      :samples="samples"
      @saved="onSaved"
      @cancel="adding = false"
    />
    <RowForm
      v-if="editing && loaded"
      :key="editing.rowNumber"
      :sheet="sheet"
      :sheet-name="definition.sheetName"
      :header-row-number="definition.headerRowNumber"
      :headers="headerTexts"
      :samples="samples"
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
      :headers="headerTexts"
      :samples="samples"
      :repeat="repeating"
      @saved="onSaved"
      @cancel="repeating = null"
    />
    <RowForm
      v-if="paying && loaded"
      :key="`pay-${paying.row.rowNumber}`"
      sheet="incomeExpenses"
      :sheet-name="INCOME_EXPENSES.sheetName"
      :header-row-number="INCOME_EXPENSES.headerRowNumber"
      :headers="paying.headers"
      :prefill="paying.prefill"
      @saved="onPaid"
      @cancel="paying = null"
    />
    <TemplateForm
      v-if="templating"
      :initial="templating.initial"
      :lists="templating.lists"
      :properties="templating.properties"
      :existing="templating.saved.templates"
      :busy="busy"
      @save="onTemplateSave"
      @cancel="templating = null"
    />
    <div v-if="confirmDelete" class="add-row" role="alertdialog" :aria-label="t('list.delete')">
      <p>{{ t("list.confirmDelete", { row: confirmDelete.rowNumber }) }}</p>
      <p class="hint">{{ rowSummary(confirmDelete) }}</p>
      <p class="actions">
        <button type="button" class="danger" :disabled="busy" @click="doDelete">{{ t("list.delete") }}</button>
        <button type="button" :disabled="busy" @click="confirmDelete = null">{{ t("common.cancel") }}</button>
      </p>
    </div>

    <div v-if="confirmBulk" class="add-row" role="alertdialog" :aria-label="t('selection.delete', { n: confirmBulk.length })">
      <p>{{ t("list.confirmBulkDelete", { n: confirmBulk.length }) }}</p>
      <ul class="hint bulk-list">
        <li v-for="row in confirmBulk" :key="row.rowNumber">{{ row.rowNumber }}: {{ rowSummary(row) }}</li>
      </ul>
      <p class="actions">
        <button type="button" class="danger" :disabled="busy" @click="doBulkDelete">{{ t("list.delete") }}</button>
        <button type="button" :disabled="busy" @click="confirmBulk = null">{{ t("common.cancel") }}</button>
      </p>
    </div>

    <p v-if="status" class="ok" role="status">{{ status }}</p>
    <p v-if="busy" class="hint" role="status">{{ t("common.working") }}</p>
    <SessionError :error="error" />
    <p v-if="problem" class="error" role="alert">{{ problem }}</p>
    <p v-if="unmarked && !busy" class="error" role="alert">{{ unmarked }}</p>

    <template v-if="loaded">
      <ColumnFilters :key="definition.sheetName" v-model="columnFilters" :columns="rows.length > 0 ? filterColumns : []">
        <section v-if="sheet" class="validation" :aria-label="t('validation.title')">
          <!-- The explicit space keeps "title: result" readable for screen readers too. -->
          <strong>{{ t("validation.title") }}:</strong>{{ " " }}
          <span v-if="invalidCount === 0" class="ok">{{ t("validation.ok") }}</span>
          <template v-else>
            <span class="missing">{{ t("validation.problems", invalidCount) }}</span>
            <label class="choice"><input v-model="onlyInvalid" type="checkbox" /> {{ t("validation.onlyInvalid") }}</label>
          </template>
        </section>
      </ColumnFilters>
      <!-- The reasons, under the checkbox that shows the faulty rows. -->
      <ul v-if="onlyInvalid" class="issues">
        <template v-for="row in pagination.visible.value" :key="row.rowNumber">
          <li v-for="(issue, i) in validation.get(row.rowNumber)" :key="i">
            {{ t("validation.rowIssue", { row: row.rowNumber, issue: issueText(issue) }) }}
            <button v-if="issue.kind === 'not-a-date' && issue.documentNumber" type="button" class="link" :disabled="busy" @click="approve(issue)">
              {{ t("validation.approve") }}
            </button>
          </li>
        </template>
      </ul>
      <p class="hint list-count">
        <template v-if="filtering">{{ t("list.shown", { shown: filtered.length, total: rows.length }) }}</template>
        <template v-else>{{ t("list.count", rows.length) }}</template>
      </p>
      <SelectionBar :count="selection.count.value" :busy="busy" @delete="startBulkDelete" @clear="selection.clear()" />
      <p v-if="rows.length === 0" class="hint">{{ t("list.empty") }}</p>
      <p v-else-if="filtered.length === 0" class="hint">{{ t("list.noMatch") }}</p>
      <div v-else class="table-wrap">
        <table class="sheet">
          <thead>
            <tr>
              <th scope="col" class="row-num">
                <input
                  type="checkbox"
                  :checked="selection.allVisible.value"
                  :indeterminate="selection.someVisible.value"
                  :disabled="busy"
                  :aria-label="t('list.selectPage')"
                  @change="selection.toggleVisible()"
                />#
              </th>
              <th v-for="i in shownColumns" :key="i" scope="col" :class="{ num: numericColumns.has(i) }">{{ headers[i] }}</th>
              <th scope="col" class="row-actions">{{ t("list.actions") }}</th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="row in pagination.visible.value"
              :key="row.rowNumber"
              :class="{ invalid: (validation.get(row.rowNumber)?.length ?? 0) > 0, ...propertyClass(propertyOf(row)) }"
              :style="propertyStyle(propertyOf(row))"
            >
              <td class="row-num">
                <input
                  type="checkbox"
                  :checked="selection.isSelected(row.rowNumber)"
                  :disabled="busy"
                  :aria-label="t('list.select', { row: row.rowNumber })"
                  @change="selection.toggle(row.rowNumber)"
                />{{ row.rowNumber }}
              </td>
              <td v-for="c in shownColumns" :key="c" :class="{ num: numericColumns.has(c) }">{{ row.cells[c] }}</td>
              <td class="row-actions">
                <div>
                  <RowMenu :label="t('list.rowMenu', { row: row.rowNumber })" :disabled="busy">
                    <button type="button" role="menuitem" @click="startEdit(row)">{{ t("list.edit") }}</button>
                    <button v-if="sheet" type="button" role="menuitem" @click="startRepeat(row)">{{ t("list.repeat") }}</button>
                    <button v-if="itemsSheet && canPay(row)" type="button" role="menuitem" @click="startPay(row)">{{ t("pay.button") }}</button>
                    <button v-if="itemsSheet" type="button" role="menuitem" @click="startTemplate(row)">{{ t("templates.saveAsTemplate") }}</button>
                    <button type="button" role="menuitem" class="ghost-danger" @click="startDelete(row)">{{ t("list.delete") }}</button>
                  </RowMenu>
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
