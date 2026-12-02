<script setup lang="ts">
// Adds one row to a sheet. The first dropdown offers what the sheet's own validation allows; the
// dependent dropdowns follow @home-finance/rules, like Apps Script does when someone edits the
// sheet. Rows written through the API do not trigger Apps Script, so the form also sets the
// dependent dropdowns on the new row itself.
import { DEPENDENT_SHEETS, type DependentChange, type DependentSheet, finalDependentRanges, findColumns } from "@home-finance/rules";
import { computed, onMounted, reactive, ref } from "vue";
import { useI18n } from "vue-i18n";
import { appendRow, batchUpdate, getRangeLists, getSheetInfo, validationSource } from "../google/sheets";
import { useSession } from "../session";

const props = defineProps<{ sheet: DependentSheet; headers: string[] }>();
const emit = defineEmits<{ saved: [rowNumber: number]; cancel: [] }>();

const { t } = useI18n();
const { spreadsheet, busy, run, withToken } = useSession();

const rules = DEPENDENT_SHEETS[props.sheet];
const definition = rules.definition;
const changesFor = rules.changes as (key: string, value: unknown) => DependentChange<string>[];
const headersByKey = definition.headers as Readonly<Record<string, string>>;
const lookup = findColumns(props.headers, headersByKey);
const columns = lookup.ok ? lookup.columns : {};
const keyByIndex = new Map(Object.entries(columns).map(([key, column]) => [column.index, key]));
const dependentKeys = Object.keys(headersByKey).filter((key) => key !== rules.rootKey);

// Per rule column: a list of choices, "blocked" until the column it depends on is filled in,
// or "free" (no list known: free text).
type Options = string[] | "blocked" | "free";
const options = reactive<Record<string, Options>>(Object.fromEntries(dependentKeys.map((key) => [key, "blocked"])));
const values = reactive<string[]>(props.headers.map(() => ""));
const fieldErrors = reactive<Record<number, string>>({});
const sheetId = ref<number | null>(null);
const ready = ref(false);

const rootIndex = computed(() => columns[rules.rootKey]?.index ?? -1);

function valueOf(key: string): string {
  const column = columns[key];
  return column ? (values[column.index] ?? "") : "";
}

onMounted(() => {
  if (!spreadsheet.value) return;
  const id = spreadsheet.value.id;
  void run(async () => {
    // The first data row's validation tells which values the sheet allows in the root column.
    const info = await withToken((token) => getSheetInfo(token, id, definition.sheetName, definition.headerRowNumber + 1));
    sheetId.value = info.sheetId;
    const source = validationSource(info.validations[rootIndex.value] ?? null);
    let rootChoices: string[] = [];
    if (source?.kind === "list") rootChoices = source.values;
    else if (source?.kind === "range") [rootChoices = []] = await withToken((token) => getRangeLists(token, id, [source.range]));
    // No validation on the sheet: fall back to the values the rules know.
    if (rootChoices.length === 0) {
      rootChoices = Object.keys(
        "taxCategoryRangeByDocumentType" in definition
          ? definition.taxCategoryRangeByDocumentType
          : definition.dependentColumns[0]!.rangeNameByItemType,
      );
    }
    options[rules.rootKey] = rootChoices;
    ready.value = true;
  });
});

// Applies the rules when a rule column changes: dependent columns are cleared and get their list.
function onRuleColumnChange(key: string) {
  const value = valueOf(key);
  delete fieldErrors[columns[key]!.index];
  if (value === "" && key === rules.rootKey) {
    for (const dependent of dependentKeys) block(dependent);
    return;
  }
  const changes = changesFor(key, value);
  const ranges = changes.filter((c): c is Extract<DependentChange<string>, { kind: "range" }> => c.kind === "range");
  for (const change of changes) {
    if (change.kind === "blocked") block(change.columnKey);
    if (change.kind === "unknown") options[change.columnKey] = "free";
  }
  if (ranges.length === 0 || !spreadsheet.value) return;
  const id = spreadsheet.value.id;
  void run(async () => {
    const lists = await withToken((token) => getRangeLists(token, id, ranges.map((r) => r.rangeName)));
    ranges.forEach((change, i) => {
      options[change.columnKey] = lists[i] ?? [];
      setValue(change.columnKey, "");
    });
  });
}

function block(key: string) {
  options[key] = "blocked";
  setValue(key, "");
}

function setValue(key: string, value: string) {
  const column = columns[key];
  if (column) values[column.index] = value;
}

function validate(): boolean {
  for (const key of Object.keys(fieldErrors)) delete fieldErrors[Number(key)];
  for (const key of [rules.rootKey, ...dependentKeys]) {
    const column = columns[key];
    if (!column) continue;
    const choice = options[key];
    if (Array.isArray(choice) && valueOf(key) === "") fieldErrors[column.index] = t("form.required");
  }
  return Object.keys(fieldErrors).length === 0;
}

function save() {
  if (!validate() || !spreadsheet.value || sheetId.value === null) return;
  const id = spreadsheet.value.id;
  const targetSheetId = sheetId.value;
  void run(async () => {
    const rowNumber = await withToken((token) =>
      appendRow(token, id, definition.sheetName, definition.headerRowNumber, values.map((v) => v.trim())),
    );
    const byKey = Object.fromEntries(Object.keys(columns).map((key) => [key, valueOf(key)]));
    const ranges = finalDependentRanges(changesFor, rules.rootKey, byKey);
    const requests = Object.entries(ranges).map(([key, rangeName]) => ({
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
    if (requests.length > 0) await withToken((token) => batchUpdate(token, id, requests));
    emit("saved", rowNumber);
  });
}
</script>

<template>
  <form class="add-row" novalidate @submit.prevent="save">
    <h3>{{ t("form.title") }}</h3>
    <p v-if="!lookup.ok" class="error" role="alert">{{ t("list.missingHeaders", { sheet: definition.sheetName, headers: lookup.missingHeaders.join(", ") }) }}</p>
    <div v-else-if="ready" class="fields">
      <label v-for="(header, index) in headers" :key="index">
        <span>{{ header }}</span>
        <template v-if="keyByIndex.has(index) && options[keyByIndex.get(index)!] !== 'free'">
          <select
            v-model="values[index]"
            :disabled="busy || options[keyByIndex.get(index)!] === 'blocked'"
            :aria-invalid="fieldErrors[index] ? 'true' : undefined"
            @change="onRuleColumnChange(keyByIndex.get(index)!)"
          >
            <option value="">
              {{ options[keyByIndex.get(index)!] === "blocked" ? t("form.blocked") : t("form.choose") }}
            </option>
            <template v-if="Array.isArray(options[keyByIndex.get(index)!])">
              <option v-for="choice in options[keyByIndex.get(index)!] as string[]" :key="choice" :value="choice">{{ choice }}</option>
            </template>
          </select>
        </template>
        <input v-else v-model="values[index]" type="text" :disabled="busy" />
        <small v-if="fieldErrors[index]" class="error">{{ fieldErrors[index] }}</small>
      </label>
    </div>
    <p class="actions">
      <button type="submit" :disabled="busy || !ready">{{ t("common.save") }}</button>
      <button type="button" :disabled="busy" @click="emit('cancel')">{{ t("common.cancel") }}</button>
    </p>
    <p class="hint">{{ t("form.hint") }}</p>
  </form>
</template>
