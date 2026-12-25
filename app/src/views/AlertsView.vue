<script setup lang="ts">
// Overdue-receivable alerts (docs/business-logic.md, "Overdue receivables"). The alert is a flag on the template of a recurring
// receivable in "Opakované položky" (SCN-ALERT-TEMPLATE). The page proposes alerts: for receivable templates
// without a decision, and from the owner's receivables in "Pohledávky a závazky" (never from
// liabilities) for items without a template. Confirming one flags the item's template, or creates
// one. The saved alerts can be edited (including the tenant's e-mail address), switched
// off, or deleted (the template stays). Rejected proposals are kept in "Upozornění" (SCN-ALERT-REJECT) and
// can be restored. Definitions left in "Upozornění" from before are moved onto templates with
// "Převést do šablon". It shows what the daily Apps Script job would do today for each saved alert.
import {
  type AlertDefinition,
  type AlertProposal,
  type ExtraColumns,
  PERIODS,
  type Period,
  RECEIVABLES_PAYABLES,
  type SavedTemplate,
  alertDefinitionOf,
  alertedTemplates,
  compareItems,
  itemLabel,
  propertiesOf,
  checkOverdue,
  detectExtraColumns,
  formatAmountCs,
  isAlertable,
  parseDefinitionInput,
  proposeTemplateAlerts,
  readItems,
  toIso,
} from "@home-finance/rules";
import { computed, reactive, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import {
  DefinitionMovedError,
  type MigrationResult,
  type ReceivablesSheet,
  addMissingHeaders,
  type SavedDefinitions,
  deleteDefinition,
  loadDefinitions,
  loadReceivableTypes,
  loadReceivablesSheet,
  loadTenants,
  migrateDefinitions,
  receivablesFrom,
  rejectProposal,
  saveAlert,
  setAlertFlag,
} from "../alerts/alertsData";
import { definitionErrorText } from "../alerts/definitionErrors";
import AlertForm from "../components/AlertForm.vue";
import Pager from "../components/Pager.vue";
import RowMenu from "../components/RowMenu.vue";
import SessionError from "../components/SessionError.vue";
import { LOCALE_TAGS, currentLocale } from "../i18n";
import { usePagination } from "../pagination";
import { loadProperties, propertyClass, propertyStyle, rememberProperties } from "../propertyColours";
import { useReloadAfterSignIn, useSession } from "../session";
import { type SavedTemplates, TemplateMovedError, loadTemplateLists, loadTemplates } from "../templates/templatesData";

defineProps<{ title: string }>();

const { t } = useI18n();
const { ready, showData, spreadsheet, spreadsheetVersion, busy, error, run, withToken } = useSession();

const sheet = ref<ReceivablesSheet | null>(null);
const extra = reactive<ExtraColumns>({ dueDate: null, amount: null, paid: null });
// The old sheet "Upozornění": rejected proposals, and definitions waiting for the migration.
const saved = ref<SavedDefinitions>({ exists: false, definitions: [], rejected: [], missingHeaders: [], header: [] });
const templates = ref<SavedTemplates>({ exists: false, templates: [], missingHeaders: [], missingAlertHeaders: [], header: [] });
const lists = ref(new Map<string, string[]>());
type RejectedItem = SavedDefinitions["rejected"][number];
// The saved alerts: receivable templates with "Upozornit" "ano" or "ne".
const savedList = computed(() => alertedTemplates(templates.value.templates).sort(compareItems));
const savedPages = usePagination(savedList);
const rejectedList = computed(() => saved.value.rejected);
const rejectedPages = usePagination(rejectedList);
const confirmDelete = ref<SavedTemplate | null>(null);
const manageStatus = ref<string | null>(null);
const rejectStatus = ref<string | null>(null);
const migrationStatus = ref<string[]>([]);

// The items the form must not add again: the saved alerts, the definitions waiting for the
// migration and the rejected proposals. When editing, also every other receivable template, so the
// edited one cannot become a second template of another item. Each gets its own negative row
// number, because the rows are in two different sheets.
function knownItems(except: SavedTemplate | null) {
  const taken = except ? templates.value.templates.filter((t) => isAlertable(t) && t !== except) : savedList.value;
  return [...taken, ...saved.value.definitions, ...saved.value.rejected.map((r) => ({ ...r, rejected: true }))].map((item, i) => ({
    counterparty: item.counterparty,
    itemSubtype: item.itemSubtype,
    property: item.property,
    rejected: "rejected" in item,
    rowNumber: -1 - i,
  }));
}

// Changing an alert, rejecting a proposal or restoring it, after checking the row is still the same
// one. `status` is where the result is shown.
function manage(action: () => Promise<unknown>, done: string, status = manageStatus) {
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
      if (e instanceof TemplateMovedError) {
        // The confirmation is closed: its row may hold another item once loaded again. The message
        // comes after loading, which clears the previous one.
        confirmDelete.value = null;
        await load();
        problem.value = t("templates.moved");
        return;
      }
      throw e;
    }
    confirmDelete.value = null;
    await load();
    status.value = done;
  });
}

function toggle(template: SavedTemplate) {
  const id = spreadsheet.value!.id;
  const on = template.alert === "on";
  manage(
    () => setAlertFlag(withToken, id, templates.value.header, template, on ? "off" : "on"),
    on ? t("alerts.deactivated", { tenant: template.counterparty }) : t("alerts.activated", { tenant: template.counterparty }),
  );
}

// Clears "Upozornit": the template stays, and the item is proposed again.
function remove(template: SavedTemplate) {
  const id = spreadsheet.value!.id;
  manage(() => setAlertFlag(withToken, id, templates.value.header, template, "undecided"), t("alerts.deleted", { tenant: template.counterparty }));
}

// Dismisses a proposal: stored in "Upozornění" as rejected, so it is not proposed again (SCN-ALERT-REJECT).
function reject(item: Editable) {
  const id = spreadsheet.value!.id;
  const header = saved.value.exists ? saved.value.header : null;
  const { counterparty: tenant } = item.proposal;
  const type = itemLabel(item.proposal);
  manage(() => rejectProposal(withToken, id, header, item.proposal), t("alerts.rejected", { tenant, type }), rejectStatus);
}

// Deletes the rejected row, so the item is proposed again.
function restore(item: RejectedItem) {
  const id = spreadsheet.value!.id;
  const { counterparty: tenant } = item;
  const type = itemLabel(item);
  manage(() => deleteDefinition(withToken, id, saved.value.header, item), t("alerts.restored", { tenant, type }), rejectStatus);
}

const tenantNames = ref<string[]>([]);
const receivableTypes = ref<string[]>([]);
// The add or edit form; a proposal can be opened in it too.
const formState = ref<{ kind: "add"; initial: Partial<AlertDefinition> | null } | { kind: "edit"; template: SavedTemplate } | null>(null);
const editedDefinition = computed(() => (formState.value?.kind === "edit" ? { ...alertDefinitionOf(formState.value.template), rowNumber: 0 } : null));

function openAdd(initial: Partial<AlertDefinition> | null = null) {
  manageStatus.value = null;
  rejectStatus.value = null;
  confirmDelete.value = null;
  formState.value = { kind: "add", initial };
}

function openEdit(template: SavedTemplate) {
  manageStatus.value = null;
  confirmDelete.value = null;
  formState.value = { kind: "edit", template };
}

// What a new template needs besides the alert: the kind of the item's latest receivable, and the
// spreadsheet's lists to guess the payment side.
function newTemplateContext() {
  const items = sheet.value ? readItems(sheet.value.header, sheet.value.rows, RECEIVABLES_PAYABLES.headerRowNumber + 1) : null;
  return { items: items?.ok ? items.items : [], lists: lists.value };
}

function onFormSave(definition: AlertDefinition) {
  const state = formState.value;
  if (!state || !spreadsheet.value) return;
  const id = spreadsheet.value.id;
  const original = state.kind === "edit" ? state.template : null;
  manage(
    async () => {
      try {
        await saveAlert(withToken, id, templates.value, definition, newTemplateContext(), original);
      } catch (e) {
        // Anything but a moved row can be saved again, so the form stays open with its values.
        if (e instanceof TemplateMovedError) formState.value = null;
        throw e;
      }
      formState.value = null;
    },
    t(original ? "alerts.updated" : "alerts.added", { tenant: definition.counterparty }),
  );
}
const problem = ref<string | null>(null);
const savedCount = ref<number | null>(null);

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

// Proposals: receivable templates without a decision, every recurring series without a template,
// and a starting point for each tenant without anything else; never an item that is rejected or
// waiting for the migration (rules: proposeTemplateAlerts).
function rebuildProposals() {
  const result = receivables.value;
  if (!result?.ok) {
    editable.value = [];
    return;
  }
  editable.value = proposeTemplateAlerts({
    rows: result.rows,
    templates: templates.value.templates,
    legacy: saved.value.definitions,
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
    note: proposal.note,
    errors: {},
  }));
}

const stale = useReloadAfterSignIn(load);

function load() {
  stale.value = true;
  if (!ready.value || !spreadsheet.value) return;
  const id = spreadsheet.value.id;
  return run(async () => {
    problem.value = null;
    savedCount.value = null;
    manageStatus.value = null;
    rejectStatus.value = null;
    migrationStatus.value = [];
    const [receivablesSheet, definitions, savedTemplates, templateLists, tenants, types] = await Promise.all([
      loadReceivablesSheet(withToken, id),
      loadDefinitions(withToken, id),
      loadTemplates(withToken, id),
      loadTemplateLists(withToken, id),
      loadTenants(withToken, id),
      loadReceivableTypes(withToken, id),
      loadProperties(withToken, id),
    ]);
    rememberProperties([...savedTemplates.templates, ...definitions.rejected].map((item) => item.property ?? ""));
    sheet.value = receivablesSheet;
    Object.assign(extra, detectExtraColumns(receivablesSheet.header));
    saved.value = definitions;
    templates.value = savedTemplates;
    lists.value = templateLists;
    tenantNames.value = tenants;
    receivableTypes.value = types;
    if (definitions.missingHeaders.length > 0) {
      problem.value = t("alerts.missingSheetHeaders", { headers: definitions.missingHeaders.join(", ") });
    }
    rebuildProposals();
    stale.value = !ready.value;
  });
}

watch(spreadsheetVersion, () => void load(), { immediate: true });
watch(() => [extra.dueDate, extra.amount, extra.paid], rebuildProposals);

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

// Adds the columns an older "Upozornění" sheet lacks (e.g. "E-mail dlužníka"), so its
// rejected proposals and definitions can be read.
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

// The templates sheet must have its required columns before an alert can be written into it.
const templatesBroken = computed(() => templates.value.missingHeaders.length > 0);
const selectedCount = computed(() => editable.value.filter((e) => e.selected).length);

// "Uložit vybrané": flags each chosen item's template, or creates one. Stops at a template whose row
// changed meanwhile: those before it stay saved, so the message says how many.
function save() {
  if (!spreadsheet.value) return;
  const chosen = editable.value.filter((e) => e.selected);
  const definitions = chosen.map(toDefinition);
  if (definitions.some((d) => d === null)) return;
  const id = spreadsheet.value.id;
  const context = newTemplateContext();
  void run(async () => {
    let state = templates.value;
    let count = 0;
    for (const definition of definitions as AlertDefinition[]) {
      try {
        const header = await saveAlert(withToken, id, state, definition, context);
        state = { ...state, header };
      } catch (e) {
        if (!(e instanceof TemplateMovedError)) throw e;
        // The message comes after loading, which clears the previous one.
        await load();
        problem.value = t("alerts.saveMoved", { tenant: definition.counterparty, n: count, total: definitions.length });
        return;
      }
      count++;
      // Saving the rest again would add this one twice: after a new sign-in the page is read again.
      stale.value = true;
    }
    await load();
    savedCount.value = count;
  });
}

const fieldName = (field: string) => t(`alerts.difference.${field}`);

// "Převést do šablon": moves the old definitions onto templates and says what happened to each.
function migrate() {
  if (!spreadsheet.value) return;
  const id = spreadsheet.value.id;
  const context = newTemplateContext();
  formState.value = null;
  void run(async () => {
    let results: MigrationResult[];
    stale.value = true;
    try {
      results = await migrateDefinitions(withToken, id, saved.value, templates.value, context);
    } catch (e) {
      if (!(e instanceof DefinitionMovedError || e instanceof TemplateMovedError)) throw e;
      await load();
      problem.value = t("alerts.migrationMoved");
      return;
    }
    await load();
    manageStatus.value = t("alerts.migrated", { n: results.length });
    migrationStatus.value = results.map((r) => {
      const params = { tenant: r.counterparty, type: itemLabel(r) };
      if (r.created) return t("alerts.migratedCreated", params);
      if (r.differences.length > 0) return t("alerts.migratedDifferences", { ...params, fields: r.differences.map(fieldName).join(", ") });
      return t("alerts.migratedFlagged", params);
    });
  });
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

// What the daily job would do today; the kind colours the card's status line.
function alertStatus(template: SavedTemplate): { kind: string; text: string } {
  if (!template.active) return { kind: "inactive", text: t("alerts.status.templateOff") };
  if (template.alert !== "on") return { kind: "inactive", text: t("alerts.status.inactive") };
  const result = receivables.value;
  if (!result?.ok) return { kind: "unknown", text: "" };
  const check = checkOverdue(alertDefinitionOf(template), result.rows, today);
  const params = { period: check.periodKey, due: formatDate(check.dueDate) };
  if (check.status === "overdue") {
    const remaining = check.row?.remaining;
    const overdue = { ...params, days: check.daysOverdue };
    const text =
      remaining === undefined ? t("alerts.status.overdue", overdue) : t("alerts.status.overduePartly", { ...overdue, remaining: formatAmountCs(remaining) });
    return { kind: check.status, text };
  }
  return { kind: check.status, text: t(`alerts.status.${check.status}`, params) };
}

const headerOptions = computed(() => sheet.value?.header.map((h, i) => ({ index: i, label: h || `#${i + 1}` })) ?? []);
</script>

<template>
  <h2>{{ title }}</h2>

  <!-- Shown in every state, so a sign-out caused by an expired token says why. -->
  <SessionError v-if="!showData" :error="error" />
  <p v-if="!showData" class="hint">
    {{ t("errors.needSpreadsheet") }} <a href="#/nastaveni">{{ t("nav.settings") }}</a>
  </p>

  <template v-else>
    <p class="hint">{{ t("alerts.intro") }}</p>
    <div class="toolbar">
      <button type="button" :disabled="busy" @click="load">{{ t("common.reload") }}</button>
      <button type="button" class="primary" :disabled="busy || !sheet || formState !== null || templatesBroken" @click="openAdd()">
        {{ t("alerts.add") }}
      </button>
    </div>
    <AlertForm
      v-if="formState"
      :key="formState.kind === 'edit' ? `edit-${formState.template.rowNumber}` : 'add'"
      :definition="editedDefinition"
      :initial="formState.kind === 'add' ? formState.initial : null"
      :tenants="tenantNames"
      :types="receivableTypes"
      :properties="receivables && receivables.ok ? propertiesOf(receivables.rows) : []"
      :existing="knownItems(formState.kind === 'edit' ? formState.template : null)"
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
    <p v-if="templatesBroken" class="error" role="alert">
      {{ t("templates.missingHeaders", { headers: templates.missingHeaders.join(", ") }) }}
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

      <section v-if="saved.definitions.length > 0" class="card" aria-labelledby="alert-legacy">
        <h3 id="alert-legacy">{{ t("alerts.legacyTitle") }}</h3>
        <p class="hint">{{ t("alerts.legacyHint") }}</p>
        <ul>
          <li v-for="definition in saved.definitions" :key="definition.rowNumber">{{ definition.counterparty }} ({{ itemLabel(definition) }})</li>
        </ul>
        <p class="actions">
          <button type="button" class="primary" :disabled="busy || templatesBroken" @click="migrate">
            {{ t("alerts.migrate", { n: saved.definitions.length }) }}
          </button>
        </p>
      </section>

      <section aria-labelledby="alert-saved">
        <h3 id="alert-saved">{{ t("alerts.savedTitle") }}</h3>
        <p class="hint">{{ t("alerts.savedHint") }}</p>
        <p v-if="manageStatus" class="ok" role="status">{{ manageStatus }}</p>
        <ul v-if="migrationStatus.length > 0" class="hint" :aria-label="t('alerts.migrationReport')">
          <li v-for="line in migrationStatus" :key="line">{{ line }}</li>
        </ul>
        <p v-if="savedList.length === 0" class="hint">{{ t("alerts.none") }}</p>
        <ul v-else class="cards">
          <li
            v-for="definition in savedPages.visible.value"
            :key="definition.rowNumber"
            :class="{ inactive: definition.alert !== 'on' || !definition.active, ...propertyClass(definition.property) }"
            :style="propertyStyle(definition.property)"
          >
            <div class="card-head">
              <strong class="card-title">{{ definition.counterparty }}</strong>
              <span class="amount">{{ formatAmount(definition.amount) }}</span>
            </div>
            <p class="card-meta">
              {{ itemLabel(definition) }} · {{ t(`alerts.period.${definition.period}`) }}, {{ t("alerts.field.dueDay").toLowerCase() }} {{ definition.dueDay }}
            </p>
            <p v-if="alertStatus(definition).text" class="status-line" :class="`status-${alertStatus(definition).kind}`">
              {{ alertStatus(definition).text }}
            </p>
            <small :class="definition.tenantEmail ? 'ok' : 'missing'">
              {{ definition.tenantEmail ? t("alerts.email.ok", { email: definition.tenantEmail }) : t("alerts.email.missing") }}
            </small>
            <p v-if="definition.note" class="hint">{{ definition.note }}</p>
            <p class="actions">
              <RowMenu :label="t('alerts.menu', { tenant: definition.counterparty, type: itemLabel(definition) })" :disabled="busy">
                <button type="button" role="menuitem" @click="openEdit(definition)">{{ t("alerts.edit") }}</button>
                <button type="button" role="menuitem" @click="toggle(definition)">
                  {{ definition.alert === "on" ? t("alerts.deactivate") : t("alerts.activate") }}
                </button>
                <button type="button" role="menuitem" class="ghost-danger" @click="((confirmDelete = definition), (manageStatus = null))">
                  {{ t("alerts.delete") }}
                </button>
              </RowMenu>
            </p>
            <div v-if="confirmDelete?.rowNumber === definition.rowNumber" role="alertdialog" :aria-label="t('alerts.delete')">
              <p>{{ t("alerts.confirmDelete", { tenant: definition.counterparty, type: itemLabel(definition) }) }}</p>
              <p class="actions">
                <button type="button" class="danger" :disabled="busy" @click="remove(definition)">{{ t("alerts.delete") }}</button>
                <button type="button" :disabled="busy" @click="confirmDelete = null">{{ t("common.cancel") }}</button>
              </p>
            </div>
          </li>
        </ul>
        <Pager v-if="savedList.length > 0" :pagination="savedPages" :label="t('list.pager')" />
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
                  ><strong>{{ item.proposal.counterparty }}</strong> · {{ itemLabel(item.proposal) }}</span
                >
                <span v-if="item.proposal.templateRowNumber !== null" class="badge ok">{{ t("alerts.fromTemplate") }}</span>
                <span v-else class="badge" :class="item.proposal.confidence === 'high' ? 'ok' : 'missing'">{{
                  t(`alerts.confidence.${item.proposal.confidence}`)
                }}</span>
              </label>
              <RowMenu :label="t('alerts.proposalMenu', { tenant: item.proposal.counterparty, type: itemLabel(item.proposal) })" :disabled="busy">
                <button type="button" role="menuitem" @click="openAdd({ ...item.proposal, tenantEmail: item.tenantEmail, note: item.note })">
                  {{ t("alerts.openInForm") }}
                </button>
                <button
                  type="button"
                  role="menuitem"
                  :disabled="saved.missingHeaders.length > 0"
                  :aria-label="t('alerts.rejectLabel', { tenant: item.proposal.counterparty, type: itemLabel(item.proposal) })"
                  @click="reject(item)"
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
            <button type="submit" :disabled="busy || selectedCount === 0 || templatesBroken">{{ t("alerts.save", { n: selectedCount }) }}</button>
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
          <li
            v-for="item in rejectedPages.visible.value"
            :key="item.rowNumber"
            class="inactive"
            :class="propertyClass(item.property)"
            :style="propertyStyle(item.property)"
          >
            <div class="card-head">
              <strong class="card-title">{{ item.counterparty }}</strong>
            </div>
            <p class="card-meta">{{ itemLabel(item) }}</p>
            <p class="actions">
              <RowMenu :label="t('alerts.rejectedMenu', { tenant: item.counterparty, type: itemLabel(item) })" :disabled="busy">
                <button type="button" role="menuitem" @click="restore(item)">{{ t("alerts.restore") }}</button>
              </RowMenu>
            </p>
          </li>
        </ul>
        <Pager v-if="saved.rejected.length > 0" :pagination="rejectedPages" :label="t('list.pager')" />
      </section>
    </template>
  </template>
</template>
