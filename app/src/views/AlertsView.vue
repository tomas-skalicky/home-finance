<script setup lang="ts">
// Overdue-receivable alerts (ADR-0006): proposes alert definitions (at least one per tenant) from
// the owner's receivables in "Pohledávky a závazky" (never from liabilities), lets the user check and
// save them or reject them (ADR-0012), add and edit definitions with every field (including the
// tenant's e-mail address, ADR-0010), switch them off or delete them, and shows what the daily Apps
// Script job would do today for each saved one, a page at a time. Rejected proposals are listed and
// can be restored. Everything is computed in the browser.
import {
  type AlertDefinition,
  type ExtraColumns,
  PERIODS,
  type Period,
  type Proposal,
  checkOverdue,
  detectExtraColumns,
  parseDefinitionInput,
  proposeAlerts,
  toIso,
} from "@home-finance/rules";
import { computed, reactive, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import {
  DefinitionMovedError,
  type ReceivablesSheet,
  addMissingHeaders,
  type SavedDefinitions,
  deleteDefinition,
  setDefinitionActive,
  loadDefinitions,
  loadReceivableTypes,
  loadReceivablesSheet,
  loadTenants,
  receivablesFrom,
  rejectProposal,
  saveDefinitions,
  updateDefinition,
} from "../alerts/alertsData";
import { definitionErrorText } from "../alerts/definitionErrors";
import AlertForm from "../components/AlertForm.vue";
import Pager from "../components/Pager.vue";
import SessionError from "../components/SessionError.vue";
import { LOCALE_TAGS, currentLocale } from "../i18n";
import { usePagination } from "../pagination";
import { useSession } from "../session";

defineProps<{ title: string }>();

const { t } = useI18n();
const { ready, spreadsheet, spreadsheetVersion, token, busy, error, run, withToken } = useSession();

const sheet = ref<ReceivablesSheet | null>(null);
const extra = reactive<ExtraColumns>({ dueDate: null, amount: null, paid: null });
const saved = ref<SavedDefinitions>({ exists: false, definitions: [], rejected: [], missingHeaders: [], header: [] });
type SavedDefinition = SavedDefinitions["definitions"][number];
type RejectedItem = SavedDefinitions["rejected"][number];
const savedList = computed(() => saved.value.definitions);
const savedPages = usePagination(savedList);
const rejectedList = computed(() => saved.value.rejected);
const rejectedPages = usePagination(rejectedList);
// Every item the form must not add again: the approved definitions and the rejected proposals.
const knownItems = computed(() => [...saved.value.definitions, ...saved.value.rejected.map((r) => ({ ...r, rejected: true }))]);
const confirmDelete = ref<SavedDefinition | null>(null);
const manageStatus = ref<string | null>(null);
const rejectStatus = ref<string | null>(null);

// Switching a definition off or on, deleting it, rejecting a proposal or restoring it, after checking
// the row is still the same one. `status` is where the result is shown.
function manage(action: () => Promise<void>, done: string, status = manageStatus) {
  if (!spreadsheet.value) return;
  manageStatus.value = null;
  rejectStatus.value = null;
  void run(async () => {
    try {
      await action();
    } catch (e) {
      if (e instanceof DefinitionMovedError) {
        problem.value = t("alerts.moved");
        return;
      }
      throw e;
    }
    confirmDelete.value = null;
    await load();
    status.value = done;
  });
}

function toggle(definition: SavedDefinition) {
  const id = spreadsheet.value!.id;
  manage(
    () => setDefinitionActive(withToken, id, saved.value.header, definition, !definition.active),
    definition.active ? t("alerts.deactivated", { tenant: definition.counterparty }) : t("alerts.activated", { tenant: definition.counterparty }),
  );
}

function remove(definition: SavedDefinition) {
  const id = spreadsheet.value!.id;
  manage(() => deleteDefinition(withToken, id, saved.value.header, definition), t("alerts.deleted", { tenant: definition.counterparty }));
}

// Dismisses a proposal: stored in "Upozornění" as rejected, so it is not proposed again (ADR-0012).
function reject(item: Editable) {
  const id = spreadsheet.value!.id;
  const header = saved.value.exists ? saved.value.header : null;
  const { counterparty: tenant, itemSubtype: type } = item.proposal;
  manage(() => rejectProposal(withToken, id, header, item.proposal), t("alerts.rejected", { tenant, type }), rejectStatus);
}

// Deletes the rejected row, so the item is proposed again.
function restore(item: RejectedItem) {
  const id = spreadsheet.value!.id;
  const { counterparty: tenant, itemSubtype: type } = item;
  manage(() => deleteDefinition(withToken, id, saved.value.header, item), t("alerts.restored", { tenant, type }), rejectStatus);
}
const tenantNames = ref<string[]>([]);
const receivableTypes = ref<string[]>([]);
// The add or edit form; a proposal can be opened in it too.
const formState = ref<{ kind: "add"; initial: Partial<AlertDefinition> | null } | { kind: "edit"; definition: SavedDefinition } | null>(null);

function openAdd(initial: Partial<AlertDefinition> | null = null) {
  manageStatus.value = null;
  rejectStatus.value = null;
  confirmDelete.value = null;
  formState.value = { kind: "add", initial };
}

function openEdit(definition: SavedDefinition) {
  manageStatus.value = null;
  confirmDelete.value = null;
  formState.value = { kind: "edit", definition };
}

function onFormSave(definition: AlertDefinition) {
  const state = formState.value;
  if (!state || !spreadsheet.value) return;
  const id = spreadsheet.value.id;
  if (state.kind === "edit") {
    manage(() => updateDefinition(withToken, id, saved.value.header, state.definition, definition), t("alerts.updated", { tenant: definition.counterparty }));
    formState.value = null;
    return;
  }
  const header = saved.value.exists ? saved.value.header : null;
  manage(() => saveDefinitions(withToken, id, header, [definition]), t("alerts.added", { tenant: definition.counterparty }));
  formState.value = null;
}
const problem = ref<string | null>(null);
const savedCount = ref<number | null>(null);

// Editable proposals; numbers are edited as text and checked on save.
type Editable = {
  selected: boolean;
  proposal: Proposal;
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

const today = (() => {
  const now = new Date();
  return toIso(now.getFullYear(), now.getMonth() + 1, now.getDate());
})();

const receivables = computed(() => {
  if (!sheet.value) return null;
  return receivablesFrom(sheet.value, extra);
});

function formatDate(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y!, m! - 1, d).toLocaleDateString(LOCALE_TAGS[currentLocale()]);
}

function formatAmount(amount: number | null): string {
  return amount === null ? "–" : amount.toLocaleString(LOCALE_TAGS[currentLocale()], { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

// Proposals: every recurring series not saved yet, and at least one for each tenant without a saved
// definition; never an item that is approved or rejected (rules: proposeAlerts).
function rebuildProposals() {
  const result = receivables.value;
  if (!result?.ok) {
    editable.value = [];
    return;
  }
  editable.value = proposeAlerts({
    rows: result.rows,
    saved: saved.value.definitions,
    rejected: saved.value.rejected,
    defaultSubtype: receivableTypes.value[0] ?? "Nájemné",
  }).map((proposal) => ({
    selected: proposal.confidence === "high",
    proposal,
    tenantEmail: proposal.tenantEmail,
    amount: proposal.amount === null ? "" : String(proposal.amount),
    period: proposal.period,
    dueDay: String(proposal.dueDay),
    dueMonth: proposal.dueMonth === null ? "" : String(proposal.dueMonth),
    graceDays: String(proposal.graceDays),
    note: "",
    errors: {},
  }));
}

function load() {
  if (!ready.value || !spreadsheet.value) return;
  const id = spreadsheet.value.id;
  return run(async () => {
    problem.value = null;
    savedCount.value = null;
    manageStatus.value = null;
    rejectStatus.value = null;
    const [receivablesSheet, definitions, tenants, types] = await Promise.all([
      loadReceivablesSheet(withToken, id),
      loadDefinitions(withToken, id),
      loadTenants(withToken, id),
      loadReceivableTypes(withToken, id),
    ]);
    sheet.value = receivablesSheet;
    Object.assign(extra, detectExtraColumns(receivablesSheet.header));
    saved.value = definitions;
    tenantNames.value = tenants;
    receivableTypes.value = types;
    if (definitions.missingHeaders.length > 0) {
      problem.value = t("alerts.missingSheetHeaders", { headers: definitions.missingHeaders.join(", ") });
    }
    rebuildProposals();
  });
}

watch([() => token.value !== null, spreadsheetVersion], () => void load(), { immediate: true });
watch(() => [extra.dueDate, extra.amount, extra.paid], rebuildProposals);

function toDefinition(item: Editable): AlertDefinition | null {
  const result = parseDefinitionInput({
    active: true,
    counterparty: item.proposal.counterparty,
    tenantEmail: item.tenantEmail,
    itemSubtype: item.proposal.itemSubtype,
    amount: item.amount,
    period: item.period,
    dueDay: item.dueDay,
    dueMonth: item.dueMonth,
    graceDays: item.graceDays,
    lastAlertedPeriod: "",
    note: item.note,
  });
  item.errors = result.ok ? {} : Object.fromEntries(Object.entries(result.errors).map(([field, error]) => [field, definitionErrorText(t, error)]));
  return result.ok ? result.definition : null;
}

// Adds the columns an older "Upozornění" sheet lacks (e.g. "E-mail nájemce", ADR-0010).
function fixHeaders() {
  if (!spreadsheet.value) return;
  const id = spreadsheet.value.id;
  const { header, missingHeaders } = saved.value;
  void run(async () => {
    await addMissingHeaders(withToken, id, header, missingHeaders);
    await load();
    manageStatus.value = t("alerts.headersAdded");
  });
}

const selectedCount = computed(() => editable.value.filter((e) => e.selected).length);

function save() {
  if (!spreadsheet.value) return;
  const chosen = editable.value.filter((e) => e.selected);
  const definitions = chosen.map(toDefinition);
  if (definitions.some((d) => d === null)) return;
  const id = spreadsheet.value.id;
  const header = saved.value.exists ? saved.value.header : null;
  void run(async () => {
    await saveDefinitions(withToken, id, header, definitions as AlertDefinition[]);
    const count = definitions.length;
    await load();
    savedCount.value = count;
  });
}

function evidenceText(proposal: Proposal): string {
  if (proposal.occurrences === 0 || !proposal.firstDueDate || !proposal.lastDueDate) return t("alerts.evidenceNone");
  const params = {
    count: proposal.occurrences,
    first: formatDate(proposal.firstDueDate),
    last: formatDate(proposal.lastDueDate),
    unpaid: proposal.unpaidCount,
  };
  return proposal.confidence === "low" ? t("alerts.evidenceFew", params) : t("alerts.evidence", params);
}

// What the daily job would do today; the kind colours the card's status line.
function alertStatus(definition: AlertDefinition): { kind: string; text: string } {
  if (!definition.active) return { kind: "inactive", text: t("alerts.status.inactive") };
  const result = receivables.value;
  if (!result?.ok) return { kind: "unknown", text: "" };
  const check = checkOverdue(definition, result.rows, today);
  const params = { period: check.periodKey, due: formatDate(check.dueDate) };
  if (check.status === "overdue") return { kind: check.status, text: t("alerts.status.overdue", { ...params, days: check.daysOverdue }) };
  return { kind: check.status, text: t(`alerts.status.${check.status}`, params) };
}

const headerOptions = computed(() => sheet.value?.header.map((h, i) => ({ index: i, label: h || `#${i + 1}` })) ?? []);
</script>

<template>
  <h2>{{ title }}</h2>

  <!-- Shown in every state, so a sign-out caused by an expired token says why. -->
  <SessionError v-if="!ready" :error="error" />
  <p v-if="!ready" class="hint">
    {{ t("errors.needSpreadsheet") }} <a href="#/nastaveni">{{ t("nav.settings") }}</a>
  </p>

  <template v-else>
    <p class="hint">{{ t("alerts.intro") }}</p>
    <div class="toolbar">
      <button type="button" :disabled="busy" @click="load">{{ t("common.reload") }}</button>
      <button type="button" class="primary" :disabled="busy || !sheet || formState !== null" @click="openAdd()">{{ t("alerts.add") }}</button>
    </div>
    <AlertForm
      v-if="formState"
      :key="formState.kind === 'edit' ? `edit-${formState.definition.rowNumber}` : 'add'"
      :definition="formState.kind === 'edit' ? formState.definition : null"
      :initial="formState.kind === 'add' ? formState.initial : null"
      :tenants="tenantNames"
      :types="receivableTypes"
      :existing="knownItems"
      :busy="busy"
      @save="onFormSave"
      @cancel="formState = null"
    />
    <p v-if="busy" class="hint" role="status">{{ t("common.working") }}</p>
    <SessionError :error="error" />
    <p v-if="problem" class="error" role="alert">{{ problem }}</p>
    <p v-if="saved.missingHeaders.length > 0" class="actions">
      <button type="button" :disabled="busy" @click="fixHeaders">{{ t("alerts.addMissingHeaders") }}</button>
    </p>
    <p v-if="receivables && !receivables.ok" class="error" role="alert">
      {{ t("list.missingHeaders", { sheet: "Pohledávky a závazky", headers: receivables.missingHeaders.join(", ") }) }}
    </p>

    <template v-if="sheet">
      <section class="card" aria-labelledby="alert-columns">
        <h3 id="alert-columns">{{ t("alerts.columns") }}</h3>
        <p class="hint">{{ t("alerts.columnsHint") }}</p>
        <div class="fields">
          <label v-for="key in ['dueDate', 'amount', 'paid'] as const" :key="key">
            <span>{{ t(`alerts.column.${key}`) }}</span>
            <select v-model="extra[key]" :disabled="busy">
              <option :value="null">{{ t("alerts.notFound") }}</option>
              <option v-for="option in headerOptions" :key="option.index" :value="option.index">{{ option.label }}</option>
            </select>
          </label>
        </div>
      </section>

      <section aria-labelledby="alert-saved">
        <h3 id="alert-saved">{{ t("alerts.savedTitle") }}</h3>
        <p v-if="manageStatus" class="ok" role="status">{{ manageStatus }}</p>
        <p v-if="saved.definitions.length === 0" class="hint">{{ t("alerts.none") }}</p>
        <ul v-else class="cards">
          <li v-for="definition in savedPages.visible.value" :key="definition.rowNumber" :class="{ inactive: !definition.active }">
            <div class="card-head">
              <strong class="card-title">{{ definition.counterparty }}</strong>
              <span class="amount">{{ formatAmount(definition.amount) }}</span>
            </div>
            <p class="card-meta">
              {{ definition.itemSubtype }} · {{ t(`alerts.period.${definition.period}`) }}, {{ t("alerts.field.dueDay").toLowerCase() }} {{ definition.dueDay }}
            </p>
            <p v-if="alertStatus(definition).text" class="status-line" :class="`status-${alertStatus(definition).kind}`">
              {{ alertStatus(definition).text }}
            </p>
            <small :class="definition.tenantEmail ? 'ok' : 'missing'">
              {{ definition.tenantEmail ? t("alerts.email.ok", { email: definition.tenantEmail }) : t("alerts.email.missing") }}
            </small>
            <p v-if="definition.note" class="hint">{{ definition.note }}</p>
            <p class="actions">
              <button type="button" :disabled="busy" @click="openEdit(definition)">{{ t("alerts.edit") }}</button>
              <button type="button" :disabled="busy" @click="toggle(definition)">
                {{ definition.active ? t("alerts.deactivate") : t("alerts.activate") }}
              </button>
              <button type="button" class="ghost-danger" :disabled="busy" @click="((confirmDelete = definition), (manageStatus = null))">
                {{ t("alerts.delete") }}
              </button>
            </p>
            <div v-if="confirmDelete?.rowNumber === definition.rowNumber" role="alertdialog" :aria-label="t('alerts.delete')">
              <p>{{ t("alerts.confirmDelete", { tenant: definition.counterparty, type: definition.itemSubtype }) }}</p>
              <p class="actions">
                <button type="button" class="danger" :disabled="busy" @click="remove(definition)">{{ t("alerts.delete") }}</button>
                <button type="button" :disabled="busy" @click="confirmDelete = null">{{ t("common.cancel") }}</button>
              </p>
            </div>
          </li>
        </ul>
        <Pager v-if="saved.definitions.length > 0" :pagination="savedPages" :label="t('list.pager')" />
      </section>

      <section aria-labelledby="alert-proposals">
        <h3 id="alert-proposals">{{ t("alerts.proposals") }}</h3>
        <p v-if="editable.length === 0" class="hint">{{ t("alerts.noProposals") }}</p>
        <form v-else novalidate @submit.prevent="save">
          <div v-for="(item, i) in editable" :key="i" class="add-row">
            <div class="proposal-head">
              <label class="choice">
                <input v-model="item.selected" type="checkbox" />
                <span
                  ><strong>{{ item.proposal.counterparty }}</strong> · {{ item.proposal.itemSubtype }}</span
                >
                <span class="badge" :class="item.proposal.confidence === 'high' ? 'ok' : 'missing'">{{
                  t(`alerts.confidence.${item.proposal.confidence}`)
                }}</span>
              </label>
              <span class="proposal-actions">
                <button type="button" class="link" :disabled="busy" @click="openAdd({ ...item.proposal, tenantEmail: item.tenantEmail, note: item.note })">
                  {{ t("alerts.openInForm") }}
                </button>
                <button
                  type="button"
                  class="link"
                  :disabled="busy || saved.missingHeaders.length > 0"
                  :aria-label="t('alerts.rejectLabel', { tenant: item.proposal.counterparty, type: item.proposal.itemSubtype })"
                  @click="reject(item)"
                >
                  {{ t("alerts.reject") }}
                </button>
              </span>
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
            <button type="submit" :disabled="busy || selectedCount === 0">{{ t("alerts.save", { n: selectedCount }) }}</button>
          </p>
        </form>
        <p v-if="savedCount !== null" class="ok" role="status">{{ t("alerts.saved", { n: savedCount }) }}</p>
      </section>

      <section aria-labelledby="alert-rejected">
        <h3 id="alert-rejected">{{ t("alerts.rejectedTitle") }}</h3>
        <p class="hint">{{ t("alerts.rejectedHint") }}</p>
        <p v-if="rejectStatus" class="ok" role="status">{{ rejectStatus }}</p>
        <p v-if="saved.rejected.length === 0" class="hint">{{ t("alerts.noRejected") }}</p>
        <ul v-else class="cards">
          <li v-for="item in rejectedPages.visible.value" :key="item.rowNumber" class="inactive">
            <div class="card-head">
              <strong class="card-title">{{ item.counterparty }}</strong>
            </div>
            <p class="card-meta">{{ item.itemSubtype }}</p>
            <p class="actions">
              <button type="button" :disabled="busy" @click="restore(item)">{{ t("alerts.restore") }}</button>
            </p>
          </li>
        </ul>
        <Pager v-if="saved.rejected.length > 0" :pagination="rejectedPages" :label="t('list.pager')" />
      </section>
    </template>
  </template>
</template>
