<script setup lang="ts">
// Adds an alert, or edits a saved one. The alert is stored on the template of the receivable in
// "Opakované položky" (SCN-ALERT-TEMPLATE): the tenant, type, amount, repetition, due day and month and the
// note are the template's, the rest the alert's.
// Tenants and receivable types are offered from the spreadsheet's lists, but free text is allowed.
// The checks are the rules' (parseDefinitionInput), shared with the proposals.
import { type AlertDefinition, DEFAULT_GRACE_DAYS, type DefinitionInput, type ItemIdentity, PERIODS, parseDefinitionInput } from "@home-finance/rules";
import { onMounted, reactive, ref } from "vue";
import { useI18n } from "vue-i18n";
import { definitionErrorText } from "../alerts/definitionErrors";

const props = defineProps<{
  definition?: (AlertDefinition & { rowNumber: number }) | null;
  // Prefill for a new definition (e.g. from a proposal).
  initial?: Partial<AlertDefinition> | null;
  tenants: string[];
  types: string[];
  // The properties used in "Pohledávky a závazky", offered for "Týkající se těchto nemovitostí".
  properties?: string[];
  // Saved definitions and rejected proposals (SCN-ALERT-REJECT), to refuse a second one for the same item
  // (tenant, type and properties).
  existing: (ItemIdentity & { rowNumber: number; rejected?: boolean })[];
  busy: boolean;
}>();
const emit = defineEmits<{ save: [definition: AlertDefinition]; cancel: [] }>();
const { t } = useI18n();

const start: Partial<AlertDefinition> = props.definition ?? props.initial ?? {};
const form = reactive<DefinitionInput>({
  active: start.active ?? true,
  counterparty: start.counterparty ?? "",
  tenantEmail: start.tenantEmail ?? "",
  itemSubtype: start.itemSubtype ?? props.types[0] ?? "",
  property: start.property ?? "",
  amount: start.amount === null || start.amount === undefined ? "" : String(start.amount),
  period: start.period ?? "monthly",
  dueDay: String(start.dueDay ?? 15),
  dueMonth: start.dueMonth === null || start.dueMonth === undefined ? "" : String(start.dueMonth),
  graceDays: String(start.graceDays ?? DEFAULT_GRACE_DAYS),
  lastAlertedPeriod: start.lastAlertedPeriod ?? "",
  note: start.note ?? "",
});
const errors = reactive<Record<string, string>>({});
const listId = `alert-form-${Math.random().toString(36).slice(2)}`;
const formId = ref(listId);
const formElement = ref<HTMLFormElement | null>(null);

// The form opens above the lists, often off screen when "Upravit" or "Otevřít ve formuláři" was
// clicked further down: bring it into view and put the cursor in its first text field.
onMounted(() => {
  formElement.value?.scrollIntoView({ block: "start" });
  formElement.value?.querySelector<HTMLInputElement>("input:not([type=checkbox])")?.focus({ preventScroll: true });
});

function submit() {
  for (const key of Object.keys(errors)) delete errors[key];
  const result = parseDefinitionInput(form, props.existing, props.definition?.rowNumber ?? null);
  if (!result.ok) {
    for (const [field, error] of Object.entries(result.errors)) errors[field] = definitionErrorText(t, error);
    return;
  }
  emit("save", result.definition);
}
</script>

<template>
  <form ref="formElement" class="add-row" novalidate @submit.prevent="submit">
    <h3>{{ definition ? t("alerts.form.editTitle", { tenant: definition.counterparty }) : t("alerts.form.addTitle") }}</h3>
    <p class="hint">{{ t("alerts.form.templateHint") }}</p>
    <div class="fields">
      <label class="choice">
        <input v-model="form.active" type="checkbox" />
        {{ t("alerts.form.active") }}
      </label>
      <label>
        <span>{{ t("alerts.form.counterparty") }}</span>
        <input v-model="form.counterparty" type="text" :list="`${formId}-tenants`" :aria-invalid="errors.counterparty ? 'true' : undefined" />
        <datalist :id="`${formId}-tenants`">
          <option v-for="tenant in tenants" :key="tenant" :value="tenant" />
        </datalist>
        <small v-if="errors.counterparty" class="error">{{ errors.counterparty }}</small>
      </label>
      <label>
        <span>{{ t("alerts.form.tenantEmail") }}</span>
        <input v-model="form.tenantEmail" type="email" autocomplete="off" :aria-invalid="errors.tenantEmail ? 'true' : undefined" />
        <small class="hint">{{ t("alerts.form.tenantEmailHint") }}</small>
        <small v-if="errors.tenantEmail" class="error">{{ errors.tenantEmail }}</small>
      </label>
      <label>
        <span>{{ t("alerts.form.itemSubtype") }}</span>
        <input v-model="form.itemSubtype" type="text" :list="`${formId}-types`" :aria-invalid="errors.itemSubtype ? 'true' : undefined" />
        <datalist :id="`${formId}-types`">
          <option v-for="type in types" :key="type" :value="type" />
        </datalist>
        <small v-if="errors.itemSubtype" class="error">{{ errors.itemSubtype }}</small>
      </label>
      <label>
        <span>{{ t("templates.field.property") }}</span>
        <input v-model="form.property" type="text" :list="`${formId}-properties`" />
        <datalist :id="`${formId}-properties`">
          <option v-for="property in properties ?? []" :key="property" :value="property" />
        </datalist>
      </label>
      <label>
        <span>{{ t("alerts.field.amount") }}</span>
        <input v-model="form.amount" type="text" inputmode="decimal" :aria-invalid="errors.amount ? 'true' : undefined" />
        <small v-if="errors.amount" class="error">{{ errors.amount }}</small>
      </label>
      <label>
        <span>{{ t("alerts.field.period") }}</span>
        <select v-model="form.period">
          <option v-for="(_, period) in PERIODS" :key="period" :value="period">{{ t(`alerts.period.${period}`) }}</option>
        </select>
      </label>
      <label>
        <span>{{ t("alerts.field.dueDay") }}</span>
        <input v-model="form.dueDay" type="text" inputmode="numeric" :aria-invalid="errors.dueDay ? 'true' : undefined" />
        <small v-if="errors.dueDay" class="error">{{ errors.dueDay }}</small>
      </label>
      <label v-if="form.period !== 'monthly'">
        <span>{{ t("alerts.field.dueMonth") }}</span>
        <input v-model="form.dueMonth" type="text" inputmode="numeric" :aria-invalid="errors.dueMonth ? 'true' : undefined" />
        <small v-if="errors.dueMonth" class="error">{{ errors.dueMonth }}</small>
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
      <label>
        <span>{{ t("alerts.field.note") }}</span>
        <input v-model="form.note" type="text" />
      </label>
    </div>
    <p class="actions">
      <button type="submit" :disabled="busy">{{ t("common.save") }}</button>
      <button type="button" :disabled="busy" @click="emit('cancel')">{{ t("common.cancel") }}</button>
    </p>
  </form>
</template>
