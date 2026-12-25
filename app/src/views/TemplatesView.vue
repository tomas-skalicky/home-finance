<script setup lang="ts">
// "Opakované položky" (SCN-TEMPLATE-ORDER): the templates of recurring receivables and liabilities, ordered by
// how likely each is to be entered next (orderTemplates), with "Zapsat" per template and "Zapsat
// vybrané" for the selected ones. Templates are made with "Uložit jako šablonu" on a row of "Pohledávky a
// závazky", or added here. A receivable's template may carry its overdue alert (SCN-ALERT-TEMPLATE), shown
// here and edited in the form or on the "Upozornění" page. Nothing is cached (ADR-0001). The
// operations on a template are in its menu (SCN-ROW-MENU); selected templates can be deleted at
// once (SCN-BULK-DELETE) or recorded at once (SCN-TEMPLATE-RECORD).
import {
  PERIODS,
  type SavedTemplate,
  type Template,
  type TemplateSchedule,
  czechDate,
  isAlertable,
  isRecorded,
  itemLabel,
  lastPaymentAccount,
  templateTitle,
  propertiesOf,
  orderTemplates,
  parseAmount,
  parseDate,
} from "@home-finance/rules";
import { computed, reactive, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import RowMenu from "../components/RowMenu.vue";
import SelectionBar from "../components/SelectionBar.vue";
import SessionError from "../components/SessionError.vue";
import TemplateForm from "../components/TemplateForm.vue";
import { useSelection } from "../selection";
import { useReloadAfterSignIn, useSession } from "../session";
import {
  type Items,
  type Recording,
  type SavedTemplates,
  TemplateMovedError,
  deleteTemplate,
  deleteTemplates,
  loadItems,
  loadPayments,
  loadTemplateLists,
  loadTemplates,
  recordOccurrences,
  saveTemplate,
  updateTemplate,
} from "../templates/templatesData";
import { loadProperties, propertyClass, propertyStyle, rememberProperties } from "../propertyColours";

defineProps<{ title: string }>();
const { t } = useI18n();
const { ready, showData, spreadsheet, spreadsheetVersion, busy, error, run, withToken } = useSession();

const saved = ref<SavedTemplates | null>(null);
const items = ref<Items | null>(null);
const lists = ref(new Map<string, string[]>());
const payments = ref<{ header: string[]; rows: string[][] }>({ header: [], rows: [] });
const status = ref<string | null>(null);
const problem = ref<string | null>(null);
const adding = ref(false);
const editing = ref<SavedTemplate | null>(null);
const confirmDelete = ref<SavedTemplate | null>(null);
// The selected templates to delete, while their deletion awaits confirmation.
const confirmBulk = ref<SavedTemplate[] | null>(null);
// Amounts typed for templates without one (energy), by template row.
const amounts = reactive<Record<number, string>>({});

// The values already used, offered as suggestions in the template form.
const suggestions = computed(() => {
  const account = payments.value.header.indexOf("Banka / Interní doklad / Pokladna");
  return {
    issuer: [...new Set(recorded.value.flatMap((i) => i.issuer ?? []))],
    account: account === -1 ? [] : [...new Set(payments.value.rows.map((r) => (r[account] ?? "").trim()).filter(Boolean))],
  };
});
// A template being edited without an account is offered the one of its last payment.
const edited = computed(() => {
  const template = editing.value;
  if (!template || template.account) return template;
  return { ...template, account: lastPaymentAccount(payments.value.header, payments.value.rows, recorded.value, template) };
});

const today = () => parseDate(new Date())!;
const recorded = computed(() => (items.value && "items" in items.value ? items.value.items : []));
const ordered = computed(() => orderTemplates(saved.value?.templates ?? [], recorded.value, today()));
// Every template is shown, so the page is the whole list.
const shownRows = computed(() => ordered.value.map((s) => s.template.rowNumber));
const selection = useSelection(shownRows, shownRows);
// The selected templates "Zapsat vybrané" writes: switched-off ones cannot be recorded, as in their menu.
const selectedActive = computed(() => ordered.value.filter((s) => s.template.active && selection.isSelected(s.template.rowNumber)));

const stale = useReloadAfterSignIn(load);

function load() {
  stale.value = true;
  if (!ready.value || !spreadsheet.value) return;
  const id = spreadsheet.value.id;
  return run(async () => {
    problem.value = null;
    // Row numbers may name other templates once loaded again.
    selection.clear();
    const properties = loadProperties(withToken, id);
    saved.value = await loadTemplates(withToken, id);
    items.value = await loadItems(withToken, id);
    lists.value = await loadTemplateLists(withToken, id);
    payments.value = await loadPayments(withToken, id).catch(() => ({ header: [], rows: [] }));
    await properties;
    rememberProperties(saved.value.templates.map((template) => template.property ?? ""));
    stale.value = !ready.value;
  });
}

function closeForms() {
  adding.value = false;
  editing.value = null;
  confirmDelete.value = null;
  confirmBulk.value = null;
}

function amountOf(template: SavedTemplate): number | null {
  return template.amount ?? parseAmount(amounts[template.rowNumber] ?? "");
}

const describe = (template: Template, period: string) => t("templates.recordedOne", { counterparty: template.counterparty, type: itemLabel(template), period });

// Writes the given schedules' next occurrences, after reading the sheet again: a period recorded
// meanwhile (in the sheet, or by the daily job) is skipped. `note` is a problem to show afterwards.
function record(schedules: TemplateSchedule<SavedTemplate>[], note: string | null = null) {
  if (!spreadsheet.value) return;
  const id = spreadsheet.value.id;
  closeForms();
  status.value = null;
  problem.value = null;
  void run(async () => {
    const fresh = await loadItems(withToken, id);
    if (!("items" in fresh)) {
      problem.value = t("list.missingHeaders", { sheet: "Pohledávky a závazky", headers: fresh.missingHeaders.join(", ") });
      return;
    }
    const recordings: Recording[] = schedules
      .filter((s) => !isRecorded(s.template, fresh.items, s.next.periodKey))
      .map((s) => ({ template: s.template, occurrence: s.next, amount: amountOf(s.template) }));
    // Some rows may be written before the sign-in expires.
    stale.value = true;
    const rows = await recordOccurrences(withToken, id, fresh.header, recordings, fresh.items);
    for (const s of schedules) delete amounts[s.template.rowNumber];
    await load();
    status.value =
      rows.length === 0
        ? t("templates.nothingRecorded")
        : [
            t("templates.recorded", rows.length),
            ...recordings.map((r, i) => `${describe(r.template, r.occurrence.periodKey)} (${t("templates.row", { row: rows[i] })})`),
          ].join(" ");
    problem.value = note;
  });
}

function recordOne(schedule: TemplateSchedule<SavedTemplate>) {
  if (amountOf(schedule.template) === null) {
    problem.value = t("templates.needAmount", { counterparty: schedule.template.counterparty });
    return;
  }
  record([schedule]);
}

// "Zapsat vybrané": the next unrecorded period of every selected active template with an amount, as
// "Zapsat" would write it; those without an amount are named.
function recordSelected() {
  const withAmount = selectedActive.value.filter((s) => amountOf(s.template) !== null);
  const without = selectedActive.value.filter((s) => amountOf(s.template) === null);
  record(withAmount, without.length > 0 ? t("templates.skippedNoAmount", { names: without.map((s) => s.template.counterparty).join(", ") }) : null);
}

// After TemplateMovedError: nothing was written, so the list is loaded again and the owner told. The
// message comes after loading, which clears the previous one.
async function reloadMoved() {
  closeForms();
  status.value = null;
  await load();
  problem.value = t("templates.moved");
}

function onSave(template: Template) {
  if (!spreadsheet.value || !saved.value) return;
  const id = spreadsheet.value.id;
  const original = editing.value;
  const header = saved.value.header;
  void run(async () => {
    try {
      if (original) await updateTemplate(withToken, id, header, original, template);
      else await saveTemplate(withToken, id, header, template);
    } catch (e) {
      if (!(e instanceof TemplateMovedError)) throw e;
      await reloadMoved();
      return;
    }
    closeForms();
    await load();
    status.value = t("templates.saved", { counterparty: template.counterparty });
  });
}

function doDelete() {
  const template = confirmDelete.value;
  if (!template || !spreadsheet.value || !saved.value) return;
  const id = spreadsheet.value.id;
  const header = saved.value.header;
  void run(async () => {
    try {
      await deleteTemplate(withToken, id, header, template);
    } catch (e) {
      if (!(e instanceof TemplateMovedError)) throw e;
      await reloadMoved();
      return;
    }
    closeForms();
    await load();
    status.value = t("templates.deleted", { counterparty: template.counterparty });
  });
}

function startBulkDelete() {
  closeForms();
  status.value = null;
  const chosen = new Set(selection.keys.value);
  confirmBulk.value = ordered.value.map((s) => s.template).filter((template) => chosen.has(template.rowNumber));
}

function doBulkDelete() {
  const chosen = confirmBulk.value;
  if (!chosen || chosen.length === 0 || !spreadsheet.value || !saved.value) return;
  const id = spreadsheet.value.id;
  const header = saved.value.header;
  void run(async () => {
    try {
      await deleteTemplates(withToken, id, header, chosen);
    } catch (e) {
      if (!(e instanceof TemplateMovedError)) throw e;
      await reloadMoved();
      return;
    }
    closeForms();
    await load();
    status.value = t("templates.bulkDeleted", { names: chosen.map(templateTitle).join(", ") });
  });
}

const repetition = (template: Template) =>
  template.period === "monthly"
    ? t("templates.repetitionMonthly", { day: template.dueDay })
    : t("templates.repetitionOther", { period: PERIODS[template.period], day: template.dueDay, month: template.dueMonth ?? 1 });
const amountText = (template: Template) => (template.amount === null ? t("templates.amountVaries") : template.amount.toLocaleString("cs-CZ"));

watch(
  spreadsheetVersion,
  () => {
    closeForms();
    status.value = null;
    void load();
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
    <p class="hint">{{ t("templates.intro") }}</p>
    <div class="toolbar">
      <button type="button" :disabled="busy" @click="load">{{ t("common.reload") }}</button>
      <button type="button" :disabled="busy || !saved || saved.missingHeaders.length > 0" @click="(closeForms(), (adding = true))">
        {{ t("templates.add") }}
      </button>
    </div>

    <TemplateForm
      v-if="adding"
      :lists="lists"
      :suggestions="suggestions"
      :properties="propertiesOf(recorded)"
      :existing="saved?.templates ?? []"
      :busy="busy"
      @save="onSave"
      @cancel="adding = false"
    />
    <TemplateForm
      v-if="editing"
      :key="editing.rowNumber"
      :template="edited"
      :lists="lists"
      :suggestions="suggestions"
      :properties="propertiesOf(recorded)"
      :existing="saved?.templates ?? []"
      :busy="busy"
      @save="onSave"
      @cancel="editing = null"
    />
    <div v-if="confirmDelete" class="add-row" role="alertdialog" :aria-label="t('list.delete')">
      <p>{{ t("templates.confirmDelete", { counterparty: confirmDelete.counterparty, type: itemLabel(confirmDelete) }) }}</p>
      <p class="actions">
        <button type="button" class="danger" :disabled="busy" @click="doDelete">{{ t("list.delete") }}</button>
        <button type="button" :disabled="busy" @click="confirmDelete = null">{{ t("common.cancel") }}</button>
      </p>
    </div>

    <div v-if="confirmBulk" class="add-row" role="alertdialog" :aria-label="t('selection.delete', { n: confirmBulk.length })">
      <p>{{ t("templates.confirmBulkDelete", { n: confirmBulk.length }) }}</p>
      <ul class="hint bulk-list">
        <li v-for="template in confirmBulk" :key="template.rowNumber">{{ templateTitle(template) }} ({{ itemLabel(template) }})</li>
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
    <p v-if="items && 'missingHeaders' in items" class="error" role="alert">
      {{ t("list.missingHeaders", { sheet: "Pohledávky a závazky", headers: items.missingHeaders.join(", ") }) }}
    </p>

    <template v-if="saved">
      <p v-if="!saved.exists" class="hint">{{ t("templates.noSheet") }}</p>
      <p v-else-if="saved.missingHeaders.length > 0" class="error" role="alert">
        {{ t("templates.missingHeaders", { headers: saved.missingHeaders.join(", ") }) }}
      </p>
      <p v-else-if="ordered.length === 0" class="hint">{{ t("templates.none") }}</p>
      <SelectionBar :count="selection.count.value" :busy="busy" @delete="startBulkDelete" @clear="selection.clear()">
        <button type="button" class="primary" :disabled="busy || selectedActive.length === 0" @click="recordSelected">
          {{ t("templates.recordSelected", { n: selectedActive.length }) }}
        </button>
      </SelectionBar>
      <div v-if="saved.exists && saved.missingHeaders.length === 0 && ordered.length > 0" class="table-wrap">
        <table class="sheet templates">
          <thead>
            <tr>
              <th scope="col" class="row-num">
                <input
                  type="checkbox"
                  :checked="selection.allVisible.value"
                  :indeterminate="selection.someVisible.value"
                  :disabled="busy"
                  :aria-label="t('templates.selectAll')"
                  @change="selection.toggleVisible()"
                />
              </th>
              <th scope="col">{{ t("templates.column.item") }}</th>
              <th scope="col">{{ t("templates.field.amount") }}</th>
              <th scope="col">{{ t("templates.field.period") }}</th>
              <th scope="col">{{ t("templates.column.next") }}</th>
              <th scope="col">{{ t("templates.column.state") }}</th>
              <th scope="col" class="row-actions">{{ t("list.actions") }}</th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="s in ordered"
              :key="s.template.rowNumber"
              :class="{ inactive: !s.template.active, ...propertyClass(s.template.property) }"
              :style="propertyStyle(s.template.property)"
            >
              <td class="row-num">
                <input
                  type="checkbox"
                  :checked="selection.isSelected(s.template.rowNumber)"
                  :disabled="busy"
                  :aria-label="t('templates.select', { name: templateTitle(s.template) })"
                  @change="selection.toggle(s.template.rowNumber)"
                />
              </td>
              <td>
                <strong>{{ templateTitle(s.template) }}</strong>
                <br />
                <small>{{ s.template.itemType }} · {{ itemLabel(s.template) }} → {{ s.template.transactionType || s.template.documentType }}</small>
                <template v-if="isAlertable(s.template) && s.template.alert !== 'undecided'">
                  <br />
                  <small :class="s.template.alert === 'on' ? 'ok' : 'missing'">{{
                    s.template.alert === "on" ? t("templates.alertOn") : t("templates.alertOff")
                  }}</small>
                </template>
              </td>
              <td class="num">{{ amountText(s.template) }}</td>
              <td>{{ repetition(s.template) }}</td>
              <td>
                <template v-if="s.template.active">
                  {{ czechDate(s.next.entryDate) }}
                  <br />
                  <small>{{ t("templates.due", { date: czechDate(s.next.dueDate), period: s.next.periodKey }) }}</small>
                </template>
                <template v-else>{{ t("templates.off") }}</template>
              </td>
              <td>
                <span v-if="s.currentRecorded" class="ok">{{ t("templates.stateRecorded") }}</span>
                <span v-else class="missing">{{ t("templates.stateMissing") }}</span>
              </td>
              <td class="row-actions">
                <div>
                  <input
                    v-if="s.template.active && s.template.amount === null"
                    v-model="amounts[s.template.rowNumber]"
                    type="text"
                    inputmode="decimal"
                    class="amount-input"
                    :aria-label="t('templates.amountFor', { counterparty: s.template.counterparty })"
                    :placeholder="t('templates.field.amount')"
                  />
                  <RowMenu :label="t('templates.menu', { name: templateTitle(s.template) })" :disabled="busy">
                    <button
                      v-if="s.template.active"
                      type="button"
                      role="menuitem"
                      :aria-label="t('templates.recordFor', { counterparty: s.template.counterparty, period: s.next.periodKey })"
                      @click="recordOne(s)"
                    >
                      {{ t("templates.record") }}
                    </button>
                    <button type="button" role="menuitem" @click="(closeForms(), (editing = s.template))">{{ t("list.edit") }}</button>
                    <button type="button" role="menuitem" class="ghost-danger" @click="(closeForms(), (confirmDelete = s.template))">
                      {{ t("list.delete") }}
                    </button>
                  </RowMenu>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </template>
  </template>
</template>
