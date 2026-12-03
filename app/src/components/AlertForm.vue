<script setup lang="ts">
// Adds an alert definition, or edits a saved one; every field of the "Upozornění" row is editable.
// Tenants and receivable types are offered from the spreadsheet's lists, but free text is allowed.
import { type AlertDefinition, PERIODS, isPeriodKey, parseAmount } from "@home-finance/rules";
import { reactive, ref } from "vue";
import { useI18n } from "vue-i18n";

const props = defineProps<{
  definition?: (AlertDefinition & { rowNumber: number }) | null;
  // Prefill for a new definition (e.g. from a proposal).
  initial?: Partial<AlertDefinition> | null;
  tenants: string[];
  types: string[];
  // Saved definitions, to refuse a second one for the same tenant and type.
  existing: (AlertDefinition & { rowNumber: number })[];
  busy: boolean;
}>();
const emit = defineEmits<{ save: [definition: AlertDefinition]; cancel: [] }>();
const { t } = useI18n();

const start: Partial<AlertDefinition> = props.definition ?? props.initial ?? {};
const form = reactive({
  active: start.active ?? true,
  counterparty: start.counterparty ?? "",
  itemSubtype: start.itemSubtype ?? props.types[0] ?? "",
  amount: start.amount === null || start.amount === undefined ? "" : String(start.amount),
  period: start.period ?? "monthly",
  dueDay: String(start.dueDay ?? 15),
  dueMonth: start.dueMonth === null || start.dueMonth === undefined ? "" : String(start.dueMonth),
  graceDays: String(start.graceDays ?? 5),
  lastAlertedPeriod: start.lastAlertedPeriod ?? "",
  note: start.note ?? "",
});
const errors = reactive<Record<string, string>>({});
const listId = `alert-form-${Math.random().toString(36).slice(2)}`;
const formId = ref(listId);

function wholeNumber(text: string, min: number, max: number): number | null {
  const value = parseAmount(text);
  return value !== null && Number.isInteger(value) && value >= min && value <= max ? value : null;
}

function submit() {
  for (const key of Object.keys(errors)) delete errors[key];
  const counterparty = form.counterparty.trim();
  const itemSubtype = form.itemSubtype.trim();
  const dueDay = wholeNumber(form.dueDay, 1, 31);
  const graceDays = wholeNumber(form.graceDays, 0, 60);
  const dueMonth = form.period === "monthly" ? null : wholeNumber(form.dueMonth, 1, 12);
  const amount = form.amount.trim() === "" ? null : parseAmount(form.amount);
  const lastAlertedPeriod = form.lastAlertedPeriod.trim();
  if (!counterparty) errors.counterparty = t("alerts.form.required");
  if (!itemSubtype) errors.itemSubtype = t("alerts.form.required");
  if (form.amount.trim() !== "" && amount === null) errors.amount = t("alerts.invalidAmount");
  if (dueDay === null) errors.dueDay = t("alerts.invalidNumber", { min: 1, max: 31 });
  if (form.period !== "monthly" && dueMonth === null) errors.dueMonth = t("alerts.invalidNumber", { min: 1, max: 12 });
  if (graceDays === null) errors.graceDays = t("alerts.invalidNumber", { min: 0, max: 60 });
  if (lastAlertedPeriod && !isPeriodKey(form.period, lastAlertedPeriod)) {
    errors.lastAlertedPeriod = t(`alerts.form.periodFormat.${form.period}`);
  }
  const duplicate = props.existing.find((d) => d.counterparty === counterparty && d.itemSubtype === itemSubtype && d.rowNumber !== props.definition?.rowNumber);
  if (counterparty && itemSubtype && duplicate) errors.counterparty = t("alerts.form.duplicate", { tenant: counterparty, type: itemSubtype });
  if (Object.keys(errors).length > 0) return;
  emit("save", {
    active: form.active,
    counterparty,
    itemSubtype,
    amount,
    period: form.period,
    dueDay: dueDay!,
    dueMonth,
    graceDays: graceDays!,
    lastAlertedPeriod,
    note: form.note.trim(),
  });
}
</script>

<template>
  <form class="add-row" novalidate @submit.prevent="submit">
    <h3>{{ definition ? t("alerts.form.editTitle", { tenant: definition.counterparty }) : t("alerts.form.addTitle") }}</h3>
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
        <span>{{ t("alerts.form.itemSubtype") }}</span>
        <input v-model="form.itemSubtype" type="text" :list="`${formId}-types`" :aria-invalid="errors.itemSubtype ? 'true' : undefined" />
        <datalist :id="`${formId}-types`">
          <option v-for="type in types" :key="type" :value="type" />
        </datalist>
        <small v-if="errors.itemSubtype" class="error">{{ errors.itemSubtype }}</small>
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
