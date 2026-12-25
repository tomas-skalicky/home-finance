<script setup lang="ts">
// The proposed alerts of the "Upozornění" page (SCN-ALERT-PROPOSE): the owner ticks, edits and saves them,
// opens one in the full form, or rejects it. What is proposed comes from @home-finance/rules
// (proposeTemplateAlerts); what happens with a choice is the page's business.
import { type AlertDefinition, type AlertProposal, PERIODS, type Period, itemLabel, parseDefinitionInput } from "@home-finance/rules";
import { computed, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { definitionErrorText } from "../alerts/definitionErrors";
import { formatDate } from "../i18n";
import { useSession } from "../session";
import RowMenu from "./RowMenu.vue";

const props = defineProps<{
  // A new array starts the editing anew.
  proposals: AlertProposal[];
  // How many were saved last, to say so.
  savedCount: number | null;
  // Whether the sheets have the columns that saving and rejecting need.
  canSave: boolean;
  canReject: boolean;
}>();
const emit = defineEmits<{ save: [definitions: AlertDefinition[]]; open: [initial: Partial<AlertDefinition>]; reject: [proposal: AlertProposal] }>();

const { t } = useI18n();
const { busy } = useSession();

// Editable proposals; numbers are edited as text and checked on save.
type Editable = {
  selected: boolean;
  proposal: AlertProposal;
  tenantEmail: string;
  amount: string;
  period: Period;
  dueDay: string;
  dueMonth: string;
  graceDays: string;
  note: string;
  errors: Record<string, string>;
};
const editable = ref<Editable[]>([]);
watch(
  () => props.proposals,
  (proposals) => {
    editable.value = proposals.map((proposal) => ({
      selected: proposal.confidence === "high",
      proposal,
      tenantEmail: proposal.tenantEmail,
      amount: proposal.amount === null ? "" : String(proposal.amount),
      period: proposal.period,
      dueDay: String(proposal.dueDay),
      dueMonth: proposal.dueMonth === null ? "" : String(proposal.dueMonth),
      graceDays: String(proposal.graceDays),
      note: proposal.note,
      errors: {},
    }));
  },
  { immediate: true },
);
const selectedCount = computed(() => editable.value.filter((e) => e.selected).length);

function toDefinition(item: Editable): AlertDefinition | null {
  const result = parseDefinitionInput({
    active: true,
    counterparty: item.proposal.counterparty,
    tenantEmail: item.tenantEmail,
    itemSubtype: item.proposal.itemSubtype,
    property: item.proposal.property,
    amount: item.amount,
    period: item.period,
    dueDay: item.dueDay,
    dueMonth: item.dueMonth,
    graceDays: item.graceDays,
    lastAlertedPeriod: item.proposal.lastAlertedPeriod,
    note: item.note,
  });
  item.errors = result.ok ? {} : Object.fromEntries(Object.entries(result.errors).map(([field, error]) => [field, definitionErrorText(t, error)]));
  return result.ok ? result.definition : null;
}

// Only when every chosen one is valid; otherwise the fields say what is wrong.
function save() {
  const definitions = editable.value.filter((e) => e.selected).map(toDefinition);
  if (definitions.every((d) => d !== null)) emit("save", definitions);
}

function evidenceText(proposal: AlertProposal): string {
  if (proposal.occurrences === 0 || !proposal.firstDueDate || !proposal.lastDueDate) {
    return proposal.templateRowNumber === null ? t("alerts.evidenceNone") : t("alerts.evidenceTemplate");
  }
  const params = {
    count: proposal.occurrences,
    first: formatDate(proposal.firstDueDate),
    last: formatDate(proposal.lastDueDate),
    unpaid: proposal.unpaidCount,
  };
  return proposal.confidence === "low" ? t("alerts.evidenceFew", params) : t("alerts.evidence", params);
}
</script>

<template>
  <section aria-labelledby="alert-proposals">
    <h3 id="alert-proposals">{{ t("alerts.proposals") }}</h3>
    <p v-if="editable.length === 0" class="hint">{{ t("alerts.noProposals") }}</p>
    <form v-else novalidate @submit.prevent="save">
      <div v-for="(item, i) in editable" :key="i" class="add-row">
        <div class="proposal-head">
          <label class="choice">
            <input v-model="item.selected" type="checkbox" />
            <span
              ><strong>{{ item.proposal.counterparty }}</strong> · {{ itemLabel(item.proposal) }}</span
            >
            <span v-if="item.proposal.templateRowNumber !== null" class="badge ok">{{ t("alerts.fromTemplate") }}</span>
            <span v-else class="badge" :class="item.proposal.confidence === 'high' ? 'ok' : 'missing'">{{
              t(`alerts.confidence.${item.proposal.confidence}`)
            }}</span>
          </label>
          <RowMenu :label="t('alerts.proposalMenu', { tenant: item.proposal.counterparty, type: itemLabel(item.proposal) })" :disabled="busy">
            <button type="button" role="menuitem" @click="emit('open', { ...item.proposal, tenantEmail: item.tenantEmail, note: item.note })">
              {{ t("alerts.openInForm") }}
            </button>
            <button
              type="button"
              role="menuitem"
              :disabled="!canReject"
              :aria-label="t('alerts.rejectLabel', { tenant: item.proposal.counterparty, type: itemLabel(item.proposal) })"
              @click="emit('reject', item.proposal)"
            >
              {{ t("alerts.reject") }}
            </button>
          </RowMenu>
        </div>
        <p class="hint">{{ evidenceText(item.proposal) }}</p>
        <div class="fields">
          <label>
            <span>{{ t("alerts.form.tenantEmail") }}</span>
            <input v-model="item.tenantEmail" type="email" autocomplete="off" :aria-invalid="item.errors.tenantEmail ? 'true' : undefined" />
            <small v-if="item.errors.tenantEmail" class="error">{{ item.errors.tenantEmail }}</small>
          </label>
          <label>
            <span>{{ t("alerts.field.amount") }}</span>
            <input v-model="item.amount" type="text" inputmode="decimal" :aria-invalid="item.errors.amount ? 'true' : undefined" />
            <small v-if="item.errors.amount" class="error">{{ item.errors.amount }}</small>
          </label>
          <label>
            <span>{{ t("alerts.field.period") }}</span>
            <select v-model="item.period">
              <option v-for="(_, period) in PERIODS" :key="period" :value="period">{{ t(`alerts.period.${period}`) }}</option>
            </select>
          </label>
          <label>
            <span>{{ t("alerts.field.dueDay") }}</span>
            <input v-model="item.dueDay" type="text" inputmode="numeric" :aria-invalid="item.errors.dueDay ? 'true' : undefined" />
            <small v-if="item.errors.dueDay" class="error">{{ item.errors.dueDay }}</small>
          </label>
          <label v-if="item.period !== 'monthly'">
            <span>{{ t("alerts.field.dueMonth") }}</span>
            <input v-model="item.dueMonth" type="text" inputmode="numeric" :aria-invalid="item.errors.dueMonth ? 'true' : undefined" />
            <small v-if="item.errors.dueMonth" class="error">{{ item.errors.dueMonth }}</small>
          </label>
          <label>
            <span>{{ t("alerts.field.graceDays") }}</span>
            <input v-model="item.graceDays" type="text" inputmode="numeric" :aria-invalid="item.errors.graceDays ? 'true' : undefined" />
            <small v-if="item.errors.graceDays" class="error">{{ item.errors.graceDays }}</small>
          </label>
          <label>
            <span>{{ t("alerts.field.note") }}</span>
            <input v-model="item.note" type="text" />
          </label>
        </div>
      </div>
      <p class="actions sticky-actions">
        <button type="submit" :disabled="busy || selectedCount === 0 || !canSave">{{ t("alerts.save", { n: selectedCount }) }}</button>
      </p>
    </form>
    <p v-if="savedCount !== null" class="ok" role="status">{{ t("alerts.saved", { n: savedCount }) }}</p>
  </section>
</template>
