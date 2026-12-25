<script setup lang="ts">
// The start page "Přehled" (SCN-OVERVIEW): receivables waiting for their payment, items to record now,
// and the number of faulty rows, each with a link to its page. It only reads; nothing is changed here.
import {
  INCOME_EXPENSES,
  type OpenReceivable,
  RECEIVABLES_PAYABLES,
  TEMPLATES,
  czechDate,
  formatAmountCs,
  itemLabel,
  parseDate,
  templateTitle,
} from "@home-finance/rules";
import { computed, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import SessionError from "../components/SessionError.vue";
import { type Lacking, type Overview, loadOverview } from "../overviewData";
import { useReloadAfterSignIn, useSession } from "../session";

defineProps<{ title: string }>();
const { t } = useI18n();
const { ready, showData, spreadsheet, spreadsheetVersion, busy, error, run, withToken } = useSession();

const overview = ref<Overview | null>(null);
const stale = useReloadAfterSignIn(load);

function load() {
  stale.value = true;
  if (!ready.value || !spreadsheet.value) return;
  const id = spreadsheet.value.id;
  return run(async () => {
    overview.value = await loadOverview(withToken, id, parseDate(new Date())!);
    stale.value = !ready.value;
  });
}

// A glance, not a second list: the rest is on the page the section links to.
const SHOWN = 5;
const receivables = computed(() => (overview.value?.receivables.ok ? overview.value.receivables.value : []));
const toRecord = computed(() => (overview.value?.toRecord.ok ? overview.value.toRecord.value : []));
const faulty = computed(() =>
  (overview.value?.faulty ?? []).map(({ sheet, rows }) => ({
    name: sheet === "incomeExpenses" ? INCOME_EXPENSES.sheetName : RECEIVABLES_PAYABLES.sheetName,
    href: sheet === "incomeExpenses" ? "#/prijmy-vydaje" : "#/pohledavky-zavazky",
    rows,
  })),
);

const lackingText = ({ sheet, headers }: Lacking) =>
  headers === null ? t("list.missingSheet", { sheet }) : t("list.missingHeaders", { sheet, headers: headers.join(", ") });

const itemOf = (open: OpenReceivable) => (open.kind === "recorded" ? open.row : open.item);

// The amount still to come.
function amountOf(open: OpenReceivable): string {
  const amount = open.kind === "recorded" ? (open.row.remaining ?? open.row.amount) : open.item.amount;
  return amount === null ? "–" : formatAmountCs(amount);
}

function stateOf(open: OpenReceivable): string {
  const late = open.daysOverdue === null ? null : t("overview.daysOverdue", open.daysOverdue);
  if (open.kind === "missing") return [t("overview.notRecorded", { period: open.periodKey }), late].join(", ");
  return [open.row.remaining === undefined ? null : t("overview.partlyPaid"), late].filter(Boolean).join(", ");
}

watch(spreadsheetVersion, () => void load(), { immediate: true });
</script>

<template>
  <h2>{{ title }}</h2>
  <SessionError v-if="!showData" :error="error" />
  <p v-if="!showData" class="hint">
    {{ t("errors.needSpreadsheet") }} <a href="#/nastaveni">{{ t("nav.settings") }}</a>
  </p>
  <template v-else>
    <div class="toolbar">
      <button type="button" :disabled="busy" @click="load">{{ t("common.reload") }}</button>
    </div>
    <p v-if="busy" class="hint" role="status">{{ t("common.working") }}</p>
    <SessionError :error="error" />

    <template v-if="overview">
      <section aria-labelledby="overview-receivables">
        <h3 id="overview-receivables">{{ t("overview.receivables") }}</h3>
        <p v-if="!overview.receivables.ok" class="error">{{ lackingText(overview.receivables.lacking) }}</p>
        <p v-else-if="receivables.length === 0" class="ok">{{ t("overview.noReceivables") }}</p>
        <ul v-else class="cards">
          <li v-for="(open, i) in receivables.slice(0, SHOWN)" :key="i">
            <div class="card-head">
              <strong class="card-title">{{ itemOf(open).counterparty }}</strong>
              <span class="amount">{{ amountOf(open) }}</span>
            </div>
            <p class="card-meta">
              {{ itemLabel(itemOf(open)) }}<template v-if="open.dueDate"> · {{ t("overview.due", { date: czechDate(open.dueDate) }) }}</template>
            </p>
            <p class="status-line" :class="{ 'status-overdue': open.daysOverdue !== null }">{{ stateOf(open) }}</p>
          </li>
        </ul>
        <p>
          <template v-if="receivables.length > SHOWN">{{ t("overview.more", receivables.length - SHOWN) }}{{ " " }}</template>
          <a href="#/pohledavky-zavazky">{{ t("overview.open", { sheet: RECEIVABLES_PAYABLES.sheetName }) }}</a>
        </p>
      </section>

      <section aria-labelledby="overview-record">
        <h3 id="overview-record">{{ t("overview.toRecord") }}</h3>
        <p v-if="!overview.toRecord.ok" class="error">{{ lackingText(overview.toRecord.lacking) }}</p>
        <p v-else-if="toRecord.length === 0" class="ok">{{ t("overview.nothingToRecord") }}</p>
        <ul v-else class="cards">
          <li v-for="s in toRecord.slice(0, SHOWN)" :key="s.template.rowNumber">
            <div class="card-head">
              <strong class="card-title">{{ templateTitle(s.template) }}</strong>
              <span class="amount">{{ s.template.amount === null ? t("templates.amountVaries") : formatAmountCs(s.template.amount) }}</span>
            </div>
            <p class="card-meta">
              {{ s.template.itemType }} · {{ itemLabel(s.template) }} · {{ t("templates.due", { date: czechDate(s.next.dueDate), period: s.next.periodKey }) }}
            </p>
          </li>
        </ul>
        <p>
          <template v-if="toRecord.length > SHOWN">{{ t("overview.more", toRecord.length - SHOWN) }}{{ " " }}</template>
          <a href="#/opakovane-polozky">{{ t("overview.open", { sheet: TEMPLATES.sheetName }) }}</a>
        </p>
      </section>

      <section aria-labelledby="overview-faulty">
        <h3 id="overview-faulty">{{ t("validation.title") }}</h3>
        <ul>
          <li v-for="part in faulty" :key="part.name">
            <a :href="part.href">{{ part.name }}</a>:{{ " " }}
            <span v-if="!part.rows.ok" class="error">{{ lackingText(part.rows.lacking) }}</span>
            <span v-else-if="part.rows.value === 0" class="ok">{{ t("validation.ok") }}</span>
            <span v-else class="missing">{{ t("validation.problems", part.rows.value) }}</span>
          </li>
        </ul>
      </section>
    </template>
  </template>
</template>
