<script setup lang="ts">
// Adds a row to a sheet, or edits one. The first dropdown offers what the sheet's own validation
// allows; the dependent dropdowns follow @home-finance/rules, like Apps Script does when someone
// edits the sheet. Rows written through the API do not trigger Apps Script, so the form also sets
// the dependent dropdowns itself. When editing, formula cells are read-only and never written, and
// the row is re-read first: if it changed meanwhile (e.g. rows were inserted), nothing is written.
// Other columns with a dropdown in the sheet (its own data validation) get that list. A sheet without
// rules (`sheet` null) has only such dropdowns and free text. "Zopakovat" (`repeat`) opens the add
// form prefilled from another row (repeatRowValues), with the dropdown chain built as when editing;
// `prefill` does the same with values from elsewhere ("Uhrazeno": the payment of a receivable).
// The form shows only the columns of the entry: none without a header, none with the result of a
// check ("Stav dokladu", isCheckHeader). A new row leaves those empty; editing never writes them.
// Each field is as wide as the values its column holds (fieldWidth): dates short, notes long.
import {
  DEPENDENT_SHEETS,
  type DependentChange,
  type DependentSheet,
  columnNumberToLetter,
  finalDependentRanges,
  findColumns,
  isCheckHeader,
  paymentAmountColumns,
  splitAmountColumns,
} from "@home-finance/rules";
import { computed, onMounted, reactive, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { SheetsApiError, a1Range, appendRow, batchUpdate, getRangeLists, getSheetInfo, getValues, updateCells, validationSource } from "../google/sheets";
import { fieldWidth } from "../fieldWidths";
import { useFormInView } from "../formInView";
import { useSession } from "../session";

export type EditTarget = { rowNumber: number; values: string[]; formulas: boolean[] };
// The row a new row repeats, and the values prefilled from it.
export type RepeatSource = { rowNumber: number; values: string[] };
// Values for a new row from elsewhere, with the form's title and a hint.
// `payment` ("Uhrazeno"): the amount, shown only in the column of the tax category and copied to its
// total; the document number is written without a field.
export type Prefill = { title: string; hint: string; values: string[]; payment?: { amount: string } };

const props = defineProps<{
  sheet: DependentSheet | null;
  sheetName: string;
  headerRowNumber: number;
  // The header texts as in the sheet, normalized; "" for a column without a header.
  headers: string[];
  // The sheet's rows, for the width of each field.
  samples?: string[][];
  edit?: EditTarget | null;
  repeat?: RepeatSource | null;
  prefill?: Prefill | null;
}>();
// The saved row's number, the values written (trimmed), e.g. for the payment date of "Uhrazeno", and
// whether its dependent dropdowns could be set.
const emit = defineEmits<{ saved: [rowNumber: number, values: string[], dropdownsSet: boolean]; cancel: [] }>();

const { t } = useI18n();
const { spreadsheet, busy, ready: signedIn, run, withToken } = useSession();

const rules = props.sheet ? DEPENDENT_SHEETS[props.sheet] : null;
const definition = rules?.definition ?? null;
const sheetName = props.sheetName;
const headerRowNumber = props.headerRowNumber;
const changesFor = (rules?.changes ?? (() => [])) as (key: string, value: unknown) => DependentChange<string>[];
const rootKey = rules?.rootKey ?? "";
const headersByKey = (definition?.headers ?? {}) as Readonly<Record<string, string>>;
const lookup = findColumns(props.headers, headersByKey);
const columns = lookup.ok ? lookup.columns : {};
const keyByIndex = new Map(Object.entries(columns).map(([key, column]) => [column.index, key]));
const dependentKeys = Object.keys(headersByKey).filter((key) => key !== rootKey);
// Lists of the other columns that have a dropdown in the sheet, by column index.
const sheetChoices = reactive<Record<number, string[]>>({});

// Per rule column: a list of choices, "blocked" until the column it depends on is filled in,
// or "free" (no list known: free text).
type Options = string[] | "blocked" | "free";
const options = reactive<Record<string, Options>>(Object.fromEntries(dependentKeys.map((key) => [key, "blocked"])));
const values = reactive<string[]>(props.headers.map((_, i) => (props.edit ?? props.repeat ?? props.prefill)?.values[i] ?? ""));
const isFormula = (index: number) => props.edit?.formulas[index] === true;
const fieldErrors = reactive<Record<number, string>>({});
const sheetId = ref<number | null>(null);
const ready = ref(false);
const formElement = ref<HTMLFormElement | null>(null);
// The fields come once their choices are read.
useFormInView(formElement, () => ready.value && !busy.value);
const conflict = ref<string | null>(null);

const rootIndex = computed(() => columns[rootKey]?.index ?? -1);

const split = props.prefill?.payment ? splitAmountColumns(props.headers) : null;
const numberIndex = props.prefill?.payment ? props.headers.indexOf("Interní číslo dokladu") : -1;
const amounts = computed(() => (split ? paymentAmountColumns(props.headers, values[columns["taxCategoryCode"]?.index ?? -1] ?? "") : null));
// The amount follows the tax category from column to column.
let keptAmount = props.prefill?.payment?.amount ?? "";
watch(
  () => amounts.value?.amount,
  (now, before) => {
    if (before !== undefined) {
      keptAmount = values[before] ?? "";
      values[before] = "";
    }
    if (now !== undefined) values[now] = keptAmount;
  },
);

// Columns that belong to the entry. A check column with a dropdown of the sheet is the owner's choice.
function isShown(index: number): boolean {
  const header = props.headers[index] ?? "";
  if (header === "" || index === numberIndex) return false;
  if (split?.all.includes(index)) return index === amounts.value?.amount;
  return !isCheckHeader(header) || keyByIndex.has(index) || sheetChoices[index] !== undefined;
}
const shown = computed(() => props.headers.map((_, index) => index).filter(isShown));

function choicesOf(index: number): string[] | null {
  const key = keyByIndex.get(index);
  const ruleChoices = key === undefined ? undefined : options[key];
  if (Array.isArray(ruleChoices)) return ruleChoices;
  if (key !== undefined && ruleChoices === "blocked") return [];
  return sheetChoices[index] ?? null;
}

// Width in characters, from the column's values in the sheet, the current value and the choices.
const widths = computed(() =>
  props.headers.map((header, index) => {
    const choices = choicesOf(index);
    const texts = [...(props.samples ?? []).map((row) => row[index] ?? ""), values[index] ?? "", ...(choices ?? [])];
    return fieldWidth(texts, header, choices === null || isFormula(index) ? "text" : "select");
  }),
);

function valueOf(key: string): string {
  const column = columns[key];
  return column ? (values[column.index] ?? "") : "";
}

function setValue(key: string, value: string) {
  const column = columns[key];
  if (column) values[column.index] = value;
}

// Applies the rules for one changed column: dependent columns get their list (and are cleared
// unless `keepValues`, used when opening an existing row).
async function applyChanges(key: string, keepValues: boolean, spreadsheetId: string) {
  const value = valueOf(key);
  if (value === "" && key === rootKey) {
    for (const dependent of dependentKeys) block(dependent);
    return [];
  }
  const changes = changesFor(key, value);
  const ranges = changes.filter((c): c is Extract<DependentChange<string>, { kind: "range" }> => c.kind === "range");
  for (const change of changes) {
    if (change.kind === "blocked") block(change.columnKey, keepValues);
    if (change.kind === "unknown") options[change.columnKey] = "free";
  }
  if (ranges.length > 0) {
    const lists = await withToken((token) =>
      getRangeLists(
        token,
        spreadsheetId,
        ranges.map((r) => r.rangeName),
      ),
    );
    ranges.forEach((change, i) => {
      options[change.columnKey] = lists[i] ?? [];
      if (!keepValues) setValue(change.columnKey, "");
    });
  }
  return changes.map((c) => c.columnKey);
}

function block(key: string, keepValue = false) {
  options[key] = "blocked";
  if (!keepValue) setValue(key, "");
}

function prepare() {
  if (!spreadsheet.value) return;
  const id = spreadsheet.value.id;
  void run(async () => {
    // The first data row's validation tells which values the sheet allows in the root column.
    const info = await withToken((token) => getSheetInfo(token, id, sheetName, headerRowNumber + 1));
    sheetId.value = info.sheetId;
    // Dropdowns of the sheet itself, for the columns no rule covers.
    const sources = props.headers
      .map((_, index) => ({ index, source: keyByIndex.has(index) ? null : validationSource(info.validations[index] ?? null) }))
      .filter((c) => c.source !== null);
    const ranges = sources.filter((c) => c.source!.kind === "range").map((c) => (c.source as { range: string }).range);
    const rangeValues = await withToken((token) => getRangeLists(token, id, ranges));
    let next = 0;
    for (const { index, source } of sources) sheetChoices[index] = source!.kind === "list" ? source!.values : (rangeValues[next++] ?? []);
    if (definition) {
      const source = validationSource(info.validations[rootIndex.value] ?? null);
      let rootChoices: string[] = [];
      if (source?.kind === "list") rootChoices = source.values;
      else if (source?.kind === "range") [rootChoices = []] = await withToken((token) => getRangeLists(token, id, [source.range]));
      // No validation on the sheet: fall back to the values the rules know.
      if (rootChoices.length === 0) {
        rootChoices = Object.keys(
          "taxCategoryRangeByDocumentType" in definition ? definition.taxCategoryRangeByDocumentType : definition.dependentColumns[0].rangeNameByItemType,
        );
      }
      options[rootKey] = rootChoices;
    }
    // Editing or repeating: build every list along the chain from the row's own values.
    if ((props.edit || props.repeat || props.prefill) && definition) {
      let level: string[] = [rootKey];
      const seen = new Set<string>();
      while (level.length > 0) {
        const next: string[] = [];
        for (const key of level.filter((k) => !seen.has(k))) {
          seen.add(key);
          next.push(...(await applyChanges(key, true, id)));
        }
        level = next;
      }
    }
    ready.value = true;
  });
}
onMounted(prepare);

// The rule column whose new lists could not be read. Its dependent dropdowns still offer the lists of
// the earlier choice, so they are read once the owner has signed in again.
let unread: string | null = null;
watch(signedIn, (now) => {
  if (!now) return;
  if (!ready.value) prepare();
  else if (unread !== null) onRuleColumnChange(unread);
});

function onRuleColumnChange(key: string) {
  delete fieldErrors[columns[key]!.index];
  if (!spreadsheet.value) return;
  const id = spreadsheet.value.id;
  unread = key;
  void run(async () => {
    await applyChanges(key, false, id);
    unread = null;
  });
}

function validate(): boolean {
  for (const key of Object.keys(fieldErrors)) delete fieldErrors[Number(key)];
  for (const key of rules ? [rootKey, ...dependentKeys] : []) {
    const column = columns[key];
    if (!column || isFormula(column.index)) continue;
    const choice = options[key];
    if (Array.isArray(choice) && valueOf(key) === "") fieldErrors[column.index] = t("form.required");
  }
  return Object.keys(fieldErrors).length === 0;
}

const sameRow = (a: readonly string[], b: readonly string[]) => {
  const trim = (r: readonly string[]) => {
    const copy = r.map((v) => String(v ?? "").trim());
    while (copy.length > 0 && copy[copy.length - 1] === "") copy.pop();
    return copy;
  };
  return JSON.stringify(trim(a)) === JSON.stringify(trim(b));
};

function save() {
  conflict.value = null;
  if (!validate() || !spreadsheet.value || sheetId.value === null) return;
  const id = spreadsheet.value.id;
  const targetSheetId = sheetId.value;
  const edit = props.edit;
  void run(async () => {
    let rowNumber: number;
    // In a new row, the columns the form does not show stay empty; editing leaves them as they are.
    const written = values.map((v, index) => (edit || isShown(index) || index === numberIndex ? v.trim() : ""));
    const total = amounts.value?.total;
    if (amounts.value && total !== undefined && total !== null) written[total] = written[amounts.value.amount]!;
    if (edit) {
      // The row must still hold what the user opened; otherwise it may be another row by now.
      const range = a1Range(sheetName, `A${edit.rowNumber}:ZZ${edit.rowNumber}`);
      const [current = []] = await withToken((token) => getValues(token, id, range));
      if (!sameRow(current, edit.values)) {
        conflict.value = t("form.conflict", { row: edit.rowNumber });
        return;
      }
      const cells = values
        .map((value, index) => ({ value: value.trim(), index }))
        .filter(({ value, index }) => !isFormula(index) && value !== (edit.values[index] ?? "").trim())
        .map(({ value, index }) => ({ range: a1Range(sheetName, `${columnNumberToLetter(index + 1)}${edit.rowNumber}`), value }));
      await withToken((token) => updateCells(token, id, cells));
      rowNumber = edit.rowNumber;
    } else {
      rowNumber = await withToken((token) => appendRow(token, id, sheetName, headerRowNumber, written));
    }
    const byKey = Object.fromEntries(Object.keys(columns).map((key) => [key, valueOf(key)]));
    const ranges = rules ? finalDependentRanges(changesFor, rootKey, byKey) : {};
    const requests = Object.entries(ranges)
      .filter(([key]) => !isFormula(columns[key]!.index))
      .map(([key, rangeName]) => ({
        setDataValidation: {
          range: {
            sheetId: targetSheetId,
            startRowIndex: rowNumber - 1,
            endRowIndex: rowNumber,
            startColumnIndex: columns[key]!.index,
            endColumnIndex: columns[key]!.index + 1,
          },
          rule: { condition: { type: "ONE_OF_RANGE", values: [{ userEnteredValue: `=${rangeName}` }] }, strict: true, showCustomUi: true },
        },
      }));
    // The row is in the sheet already, so it counts as saved whatever happens to its dropdowns: a form
    // left open would add the row a second time (SCN-ADD-ROW).
    let failure: unknown = null;
    if (requests.length > 0) await withToken((token) => batchUpdate(token, id, requests)).catch((e: unknown) => (failure = e ?? new Error()));
    emit("saved", rowNumber, written, failure === null);
    // An expired sign-in is still reported as such.
    if (failure instanceof SheetsApiError && failure.status === 401) throw failure;
  });
}
</script>

<template>
  <form ref="formElement" class="add-row" novalidate @submit.prevent="save">
    <h3>
      {{
        edit ? t("form.editTitle", { row: edit.rowNumber }) : repeat ? t("form.repeatTitle", { row: repeat.rowNumber }) : (prefill?.title ?? t("form.title"))
      }}
    </h3>
    <p v-if="repeat" class="hint">{{ t("form.repeatHint") }}</p>
    <p v-if="prefill" class="hint">{{ prefill.hint }}</p>
    <p v-if="!lookup.ok" class="error" role="alert">{{ t("list.missingHeaders", { sheet: sheetName, headers: lookup.missingHeaders.join(", ") }) }}</p>
    <div v-else-if="ready" class="fields sized">
      <label v-for="index in shown" :key="index" :style="{ '--field-ch': widths[index] }">
        <span>{{ headers[index] }}</span>
        <input v-if="isFormula(index)" :value="values[index]" type="text" disabled :title="t('form.formula')" />
        <template v-else-if="keyByIndex.has(index) && options[keyByIndex.get(index)!] !== 'free'">
          <select
            v-model="values[index]"
            :disabled="busy || options[keyByIndex.get(index)!] === 'blocked'"
            :aria-invalid="fieldErrors[index] ? 'true' : undefined"
            @change="onRuleColumnChange(keyByIndex.get(index)!)"
          >
            <option value="">
              {{ options[keyByIndex.get(index)!] === "blocked" ? t("form.blocked") : t("form.choose") }}
            </option>
            <!-- A current value the list does not offer stays visible, so editing does not lose it. -->
            <option
              v-if="values[index] && Array.isArray(options[keyByIndex.get(index)!]) && !(options[keyByIndex.get(index)!] as string[]).includes(values[index]!)"
              :value="values[index]"
            >
              {{ values[index] }} ({{ t("form.notInList") }})
            </option>
            <template v-if="Array.isArray(options[keyByIndex.get(index)!])">
              <option v-for="choice in options[keyByIndex.get(index)!] as string[]" :key="choice" :value="choice">{{ choice }}</option>
            </template>
          </select>
        </template>
        <select v-else-if="sheetChoices[index]" v-model="values[index]" :disabled="busy">
          <option value="">{{ t("form.choose") }}</option>
          <option v-if="values[index] && !sheetChoices[index]!.includes(values[index]!)" :value="values[index]">
            {{ values[index] }} ({{ t("form.notInList") }})
          </option>
          <option v-for="choice in sheetChoices[index]" :key="choice" :value="choice">{{ choice }}</option>
        </select>
        <input v-else v-model="values[index]" type="text" :disabled="busy" />
        <small v-if="isFormula(index)" class="hint">{{ t("form.formula") }}</small>
        <small v-if="fieldErrors[index]" class="error">{{ fieldErrors[index] }}</small>
      </label>
    </div>
    <p v-if="conflict" class="error" role="alert">{{ conflict }}</p>
    <p class="actions">
      <button type="submit" :disabled="busy || !ready">{{ t("common.save") }}</button>
      <button type="button" :disabled="busy" @click="emit('cancel')">{{ t("common.cancel") }}</button>
    </p>
    <p class="hint">{{ t("form.hint") }}</p>
  </form>
</template>
