<script setup lang="ts">
// Adds a template of a recurring item, or edits a saved one (sheet "Opakované položky", SCN-TEMPLATE-SAVE).
// The upper part is the item in "Pohledávky a závazky", the lower part its payment in "Příjmy a
// výdaje". The item's type, counterparty, properties and kind, the due day and the tax category are
// chosen from select boxes: the spreadsheet's lists for the chosen type (the properties used in
// "Pohledávky a závazky", the days 1–31). A saved value that is not in the list stays offered,
// marked, so opening a template never changes it. The transaction type takes free text with
// suggestions. A receivable has a third part, its overdue alert (SCN-ALERT-TEMPLATE); a liability never has one.
// The checks are the rules' (parseTemplateInput).
import {
  type AlertFlag,
  DUE_IN_TEXT,
  INCOME_EXPENSES,
  ITEM_TYPES,
  PERIODS,
  RECEIVABLES_PAYABLES,
  type SavedTemplate,
  type Template,
  type TemplateError,
  isAlertable,
  parseTemplateInput,
  templateTitle,
  templateToInput,
} from "@home-finance/rules";
import { computed, reactive, ref } from "vue";
import { useI18n } from "vue-i18n";
import { useFormInView } from "../formInView";

const props = defineProps<{
  template?: SavedTemplate | null;
  // Prefill for a new template (e.g. from a row, "Uložit jako šablonu").
  initial?: Partial<Template> | null;
  // The spreadsheet's named ranges by name (TEMPLATE_FORM_RANGES).
  lists: Map<string, string[]>;
  // The properties used in "Pohledávky a závazky", offered for "Týkající se těchto nemovitostí".
  properties?: string[];
  // Values used before, suggested for "Vystavil" and "Banka / Interní doklad / Pokladna".
  suggestions?: { issuer: string[]; account: string[] };
  // Saved templates, to refuse a second one for the same item.
  existing: SavedTemplate[];
  busy: boolean;
}>();
const emit = defineEmits<{ save: [template: Template]; cancel: [] }>();
const { t } = useI18n();

const form = reactive(templateToInput(props.template ?? props.initial ?? { itemType: ITEM_TYPES.receivable, documentType: "Příjem" }));
const errors = reactive<Record<string, string>>({});
const formElement = ref<HTMLFormElement | null>(null);
useFormInView(formElement);
// "Upozornit" as a checkbox: ticked is "ano"; unticking a saved "ano" or "ne" is "ne" (switched
// off), unticking an undecided one leaves it undecided, so the item can still be proposed.
const initialAlert: AlertFlag = form.alert;
const alertOn = computed({
  get: () => form.alert === "on",
  set: (on: boolean) => (form.alert = on ? "on" : initialAlert === "undecided" ? "undecided" : "off"),
});
const formId = `template-form-${Math.random().toString(36).slice(2)}`;

// The list of a dependent column of "Pohledávky a závazky" for the chosen type.
const itemList = (columnKey: string) => {
  const column = RECEIVABLES_PAYABLES.dependentColumns.find((c) => c.columnKey === columnKey);
  const name = (column?.rangeNameByItemType as Record<string, string> | undefined)?.[form.itemType];
  return name ? (props.lists.get(name) ?? []) : [];
};
const DUE_DAYS = Array.from({ length: 31 }, (_, i) => String(i + 1));
const choices = computed(() => ({
  itemSubtype: itemList("itemSubtype"),
  counterparty: itemList("counterparty"),
  itemKind: itemList("itemKind"),
  property: props.properties ?? [],
  dueDay: DUE_DAYS,
  taxCategoryCode: props.lists.get((INCOME_EXPENSES.taxCategoryRangeByDocumentType as Record<string, string>)[form.documentType] ?? "") ?? [],
  transactionType: props.lists.get((INCOME_EXPENSES.transactionTypeRangeByTaxCategoryCode as Record<string, string>)[form.taxCategoryCode] ?? "") ?? [],
}));
// A value of a select box that its list does not hold (typed into the sheet, or the list changed):
// still offered, marked, so it is neither lost nor taken for a valid choice.
type SelectKey = "itemSubtype" | "counterparty" | "property" | "itemKind" | "dueDay" | "taxCategoryCode";
const notInList = (key: SelectKey) => form[key] !== "" && !choices.value[key].includes(form[key]);
const documentTypes = Object.keys(INCOME_EXPENSES.taxCategoryRangeByDocumentType);

function errorText(error: TemplateError): string {
  switch (error.code) {
    case "required":
      return t("templates.form.required");
    case "number":
      return t("templates.form.number", { min: error.min, max: error.max });
    case "amount":
      return t("templates.form.amount");
    case "fixed-needs-amount":
      return t("templates.form.fixedNeedsAmount");
    case "tax-category":
      return t("templates.form.taxCategory", { documentType: error.documentType });
    case "duplicate":
      return t("templates.form.duplicate", { counterparty: error.counterparty, type: error.type });
    case "email":
      return t("alerts.form.invalidEmail");
    case "period-format":
      return t(`alerts.form.periodFormat.${error.period}`);
  }
}

function submit() {
  for (const key of Object.keys(errors)) delete errors[key];
  const result = parseTemplateInput(form, props.existing, props.template?.rowNumber ?? null);
  if (!result.ok) {
    for (const [field, error] of Object.entries(result.errors)) errors[field] = errorText(error);
    return;
  }
  emit("save", result.template);
}
</script>

<template>
  <form ref="formElement" class="add-row" novalidate :aria-label="t('templates.form.title')" @submit.prevent="submit">
    <h3>{{ template ? t("templates.form.editTitle", { counterparty: templateTitle(template) }) : t("templates.form.title") }}</h3>
    <div class="fields">
      <label>
        <span>{{ t("templates.field.name") }}</span>
        <input v-model="form.name" type="text" />
        <small class="hint">{{ t("templates.form.nameHint") }}</small>
      </label>
      <label class="choice">
        <input v-model="form.active" type="checkbox" />
        {{ t("templates.form.active") }}
      </label>
      <label>
        <span>{{ t("templates.field.itemType") }}</span>
        <select v-model="form.itemType" :aria-invalid="errors.itemType ? 'true' : undefined">
          <option v-for="type in Object.values(ITEM_TYPES)" :key="type" :value="type">{{ type }}</option>
        </select>
        <small v-if="errors.itemType" class="error">{{ errors.itemType }}</small>
      </label>
      <label v-for="key in ['itemSubtype', 'counterparty', 'property', 'itemKind'] as const" :key="key">
        <span>{{ t(`templates.field.${key}`) }}</span>
        <select v-model="form[key]" :aria-invalid="errors[key] ? 'true' : undefined">
          <option value="">{{ t("form.choose") }}</option>
          <option v-if="notInList(key)" :value="form[key]">{{ form[key] }} ({{ t("form.notInList") }})</option>
          <option v-for="choice in choices[key]" :key="choice" :value="choice">{{ choice }}</option>
        </select>
        <small v-if="errors[key]" class="error">{{ errors[key] }}</small>
      </label>
      <label>
        <span>{{ t("templates.field.amount") }}</span>
        <input v-model="form.amount" type="text" inputmode="decimal" :aria-invalid="errors.amount ? 'true' : undefined" />
        <small class="hint">{{ t("templates.form.amountHint") }}</small>
        <small v-if="errors.amount" class="error">{{ errors.amount }}</small>
      </label>
      <label class="choice">
        <input v-model="form.fixedAmount" type="checkbox" />
        {{ t("templates.form.fixedAmount") }}
      </label>
      <label>
        <span>{{ t("templates.field.period") }}</span>
        <select v-model="form.period">
          <option v-for="(_, period) in PERIODS" :key="period" :value="period">{{ t(`alerts.period.${period}`) }}</option>
        </select>
      </label>
      <label>
        <span>{{ t("templates.field.dueDay") }}</span>
        <select v-model="form.dueDay" :aria-invalid="errors.dueDay ? 'true' : undefined">
          <option value="">{{ t("form.choose") }}</option>
          <option v-if="notInList('dueDay')" :value="form.dueDay">{{ form.dueDay }} ({{ t("form.notInList") }})</option>
          <option v-for="day in choices.dueDay" :key="day" :value="day">{{ day }}</option>
        </select>
        <small v-if="errors.dueDay" class="error">{{ errors.dueDay }}</small>
      </label>
      <label>
        <span>{{ t("templates.field.dueIn") }}</span>
        <select v-model="form.dueIn">
          <!-- The sheet keeps the Czech text (DUE_IN_TEXT). -->
          <option v-for="(_, value) in DUE_IN_TEXT" :key="value" :value="value">{{ t(`templates.dueInValue.${value}`) }}</option>
        </select>
      </label>
      <label v-if="form.period !== 'monthly'">
        <span>{{ t("templates.field.dueMonth") }}</span>
        <input v-model="form.dueMonth" type="text" inputmode="numeric" :aria-invalid="errors.dueMonth ? 'true' : undefined" />
        <small v-if="errors.dueMonth" class="error">{{ errors.dueMonth }}</small>
      </label>
      <label>
        <span>{{ t("templates.field.documentNumber") }}</span>
        <input v-model="form.documentNumber" type="text" />
        <small class="hint">{{ t("templates.form.documentNumberHint") }}</small>
      </label>
      <label>
        <span>{{ t("templates.field.issuer") }}</span>
        <input v-model="form.issuer" type="text" :list="`${formId}-issuer`" />
        <datalist :id="`${formId}-issuer`">
          <option v-for="choice in suggestions?.issuer ?? []" :key="choice" :value="choice" />
        </datalist>
      </label>
      <label v-for="key in ['externalNumber', 'variableSymbol'] as const" :key="key">
        <span>{{ t(`templates.field.${key}`) }}</span>
        <input v-model="form[key]" type="text" />
      </label>
      <label>
        <span>{{ t("templates.field.note") }}</span>
        <input v-model="form.note" type="text" />
        <small class="hint">{{ t("templates.form.noteHint") }}</small>
      </label>
    </div>
    <h4>{{ t("templates.form.payment") }}</h4>
    <p class="hint">{{ t("templates.form.paymentHint") }}</p>
    <div class="fields">
      <label>
        <span>{{ t("templates.field.documentType") }}</span>
        <select v-model="form.documentType" :aria-invalid="errors.documentType ? 'true' : undefined">
          <option value="">{{ t("form.choose") }}</option>
          <option v-for="type in documentTypes" :key="type" :value="type">{{ type }}</option>
        </select>
        <small v-if="errors.documentType" class="error">{{ errors.documentType }}</small>
      </label>
      <label>
        <span>{{ t("templates.field.taxCategoryCode") }}</span>
        <select v-model="form.taxCategoryCode" :aria-invalid="errors.taxCategoryCode ? 'true' : undefined">
          <option value="">{{ t("form.choose") }}</option>
          <option v-if="notInList('taxCategoryCode')" :value="form.taxCategoryCode">{{ form.taxCategoryCode }} ({{ t("form.notInList") }})</option>
          <option v-for="choice in choices.taxCategoryCode" :key="choice" :value="choice">{{ choice }}</option>
        </select>
        <small v-if="errors.taxCategoryCode" class="error">{{ errors.taxCategoryCode }}</small>
      </label>
      <label>
        <span>{{ t("templates.field.transactionType") }}</span>
        <input v-model="form.transactionType" type="text" :list="`${formId}-transactionType`" :aria-invalid="errors.transactionType ? 'true' : undefined" />
        <datalist :id="`${formId}-transactionType`">
          <option v-for="choice in choices.transactionType" :key="choice" :value="choice" />
        </datalist>
        <small v-if="errors.transactionType" class="error">{{ errors.transactionType }}</small>
      </label>
      <label>
        <span>{{ t("templates.field.account") }}</span>
        <input v-model="form.account" type="text" :list="`${formId}-account`" />
        <datalist :id="`${formId}-account`">
          <option v-for="choice in suggestions?.account ?? []" :key="choice" :value="choice" />
        </datalist>
      </label>
    </div>
    <template v-if="isAlertable(form)">
      <h4>{{ t("templates.form.alertTitle") }}</h4>
      <p class="hint">{{ t("templates.form.alertHint") }}</p>
      <div class="fields">
        <label class="choice">
          <input v-model="alertOn" type="checkbox" />
          {{ t("templates.form.alert") }}
        </label>
        <template v-if="alertOn">
          <label>
            <span>{{ t("alerts.form.tenantEmail") }}</span>
            <input v-model="form.tenantEmail" type="email" autocomplete="off" :aria-invalid="errors.tenantEmail ? 'true' : undefined" />
            <small class="hint">{{ t("alerts.form.tenantEmailHint") }}</small>
            <small v-if="errors.tenantEmail" class="error">{{ errors.tenantEmail }}</small>
          </label>
          <label>
            <span>{{ t("alerts.field.graceDays") }}</span>
            <input v-model="form.graceDays" type="text" inputmode="numeric" :aria-invalid="errors.graceDays ? 'true' : undefined" />
            <small v-if="errors.graceDays" class="error">{{ errors.graceDays }}</small>
          </label>
          <label>
            <span>{{ t("alerts.form.lastAlertedPeriod") }}</span>
            <input
              v-model="form.lastAlertedPeriod"
              type="text"
              :placeholder="t(`alerts.form.periodPlaceholder.${form.period}`)"
              :aria-invalid="errors.lastAlertedPeriod ? 'true' : undefined"
            />
            <small class="hint">{{ t("alerts.form.lastAlertedHint") }}</small>
            <small v-if="errors.lastAlertedPeriod" class="error">{{ errors.lastAlertedPeriod }}</small>
          </label>
        </template>
      </div>
    </template>
    <p class="actions">
      <button type="submit" :disabled="busy">{{ t("common.save") }}</button>
      <button type="button" :disabled="busy" @click="emit('cancel')">{{ t("common.cancel") }}</button>
    </p>
  </form>
</template>
