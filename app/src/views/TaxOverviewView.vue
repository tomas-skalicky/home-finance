<script setup lang="ts">
// "Daňový přehled" (SCN-TAX-OVERVIEW): the rows of "Příjmy a výdaje" summed for one year,
// per property and per tax category, and the actual expenses compared with the 30 % flat rate for
// rental income (SCN-TAX-FLAT-RATE). Depreciation on "Zásoby a majetek" counts too, when the sheet and
// its columns are there (SCN-TAX-DEPRECIATION). Read only, read fresh each time (ADR-0001);
// the sums are in @home-finance/rules.
import {
  ASSETS,
  type DepreciationRows,
  type DepreciationSkipReason,
  FLAT_RATE_RENTAL,
  INCOME_EXPENSES,
  type SkipReason,
  TAX_BUCKETS,
  type TaxRows,
  readDepreciationRows,
  readTaxRows,
  taxOverview,
  taxYears,
} from "@home-finance/rules";
import { computed, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import SessionError from "../components/SessionError.vue";
import { a1Range, getRawValues, getSheetTitles } from "../google/sheets";
import { loadProperties, propertyClass, propertyStyle, rememberProperties } from "../propertyColours";
import { useReloadAfterSignIn, useSession } from "../session";

defineProps<{ title: string }>();
const { t } = useI18n();
const { ready, showData, spreadsheet, spreadsheetVersion, busy, error, run, withToken } = useSession();

const data = ref<TaxRows | null>(null);
// "Zásoby a majetek": "missing" when the spreadsheet has no such sheet.
const assets = ref<DepreciationRows | "missing" | null>(null);
const year = ref<number | null>(null);

const assetRows = computed(() => (assets.value !== null && assets.value !== "missing" && assets.value.ok ? assets.value : null));
const entries = computed(() => (data.value?.ok ? [...data.value.entries, ...(assetRows.value?.entries ?? [])] : []));
const years = computed(() => taxYears(entries.value));
const overview = computed(() => (year.value === null ? null : taxOverview(entries.value, year.value)));
// Rows left out of the chosen year; a row without a date belongs to no year, so it is named in each.
const skipped = computed(() => (data.value?.ok ? data.value.skipped.filter((s) => s.year === null || s.year === year.value) : []));
const skippedAssets = computed(() => (assetRows.value?.skipped ?? []).filter((s) => s.year === null || s.year === year.value));

const SKIP_KEYS: Record<SkipReason, string> = { "no-date": "tax.skipped.noDate", "no-amount": "tax.skipped.noAmount", "no-category": "tax.skipped.noCategory" };
const ASSET_SKIP_KEYS: Record<DepreciationSkipReason, string> = { "no-date": "tax.assets.skipped.noDate", "no-amount": "tax.assets.skipped.noAmount" };
const DEPRECIATION_COLUMNS = ["closingRows", "assets", "assetsNonDeductible"] as const;

const stale = useReloadAfterSignIn(load);

function load() {
  stale.value = true;
  if (!ready.value || !spreadsheet.value) return;
  const id = spreadsheet.value.id;
  void run(async () => {
    const { sheetName, headerRowNumber } = INCOME_EXPENSES;
    // From row 1: the labels "Příjem" and "Výdaj" in a row above the header tell the split amount
    // columns apart (SCN-TAX-OVERVIEW).
    const { values } = await withToken((accessToken) => getRawValues(accessToken, id, a1Range(sheetName, "A1:ZZ")));
    const above = values.slice(0, headerRowNumber - 1);
    const header = values[headerRowNumber - 1] ?? [];
    data.value = readTaxRows(header, values.slice(headerRowNumber), headerRowNumber + 1, above);
    // Depreciation from "Zásoby a majetek", if the spreadsheet has it; its header row is found by text.
    const titles = await withToken((accessToken) => getSheetTitles(accessToken, id));
    assets.value = titles.includes(ASSETS.sheetName)
      ? readDepreciationRows((await withToken((accessToken) => getRawValues(accessToken, id, a1Range(ASSETS.sheetName, "A1:ZZ")))).values)
      : "missing";
    await loadProperties(withToken, id);
    rememberProperties(entries.value.map((entry) => entry.property));
    if (year.value === null || !years.value.includes(year.value)) year.value = years.value[0] ?? null;
    stale.value = !ready.value;
  });
}

const money = (value: number) => value.toLocaleString("cs-CZ", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

watch(spreadsheetVersion, load, { immediate: true });
</script>

<template>
  <h2>{{ title }}</h2>
  <SessionError v-if="!showData" :error="error" />
  <p v-if="!showData" class="hint">
    {{ t("errors.needSpreadsheet") }} <a href="#/nastaveni">{{ t("nav.settings") }}</a>
  </p>
  <template v-else>
    <p class="hint">{{ t("tax.intro") }}</p>
    <div class="toolbar">
      <button type="button" :disabled="busy" @click="load">{{ t("common.reload") }}</button>
    </div>
    <p v-if="busy" class="hint" role="status">{{ t("common.working") }}</p>
    <SessionError :error="error" />

    <template v-if="data">
      <p v-if="!data.ok" class="error" role="alert">{{ t("tax.missingHeaders", { headers: data.missingHeaders.join(", ") }) }}</p>
      <p v-else-if="years.length === 0" class="hint">{{ t("tax.noRows") }}</p>
      <template v-else-if="overview">
        <div class="fields sheet-choice">
          <label>
            <span>{{ t("tax.year") }}</span>
            <select v-model="year" :disabled="busy">
              <option v-for="y in years" :key="y" :value="y">{{ y }}</option>
            </select>
          </label>
        </div>
        <p v-if="!data.hasPropertyColumn" class="hint">{{ t("tax.noPropertyColumn") }}</p>
        <p v-if="assets === 'missing'" class="hint">{{ t("tax.assets.missingSheet") }}</p>
        <p v-else-if="assets && !assets.ok" class="hint">{{ t("tax.assets.missingHeaders", { headers: assets.missingHeaders.join(", ") }) }}</p>
        <p v-else-if="assetRows && !assetRows.hasPropertyColumn" class="hint">{{ t("tax.assets.noPropertyColumn") }}</p>

        <!-- Wide tables scroll sideways, with the keyboard too (SCN-ACCESSIBLE). -->
        <div class="table-wrap" role="region" :aria-label="t('tax.tableLabel', { year: overview.year })" tabindex="0">
          <table class="sheet tax-overview" :aria-label="t('tax.tableLabel', { year: overview.year })">
            <thead>
              <tr>
                <th scope="col">{{ t("tax.column.property") }}</th>
                <th v-for="bucket in TAX_BUCKETS" :key="bucket" scope="col" class="num">{{ t(`tax.column.${bucket}`) }}</th>
                <th scope="col" class="num">{{ t("tax.column.taxResult") }}</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="p in overview.properties" :key="p.property" :class="propertyClass(p.property)" :style="propertyStyle(p.property)">
                <td>{{ p.property || t("tax.noProperty") }}</td>
                <td v-for="bucket in TAX_BUCKETS" :key="bucket" class="num">{{ money(p.totals[bucket]) }}</td>
                <td class="num">{{ money(p.totals.taxResult) }}</td>
              </tr>
            </tbody>
            <tfoot>
              <tr>
                <td>{{ t("tax.total") }}</td>
                <td v-for="bucket in TAX_BUCKETS" :key="bucket" class="num">{{ money(overview.total[bucket]) }}</td>
                <td class="num">{{ money(overview.total.taxResult) }}</td>
              </tr>
            </tfoot>
          </table>
        </div>

        <section v-if="overview.depreciation">
          <h3>{{ t("tax.assets.title") }}</h3>
          <p class="hint">{{ t("tax.assets.hint") }}</p>
          <div class="table-wrap" role="region" :aria-label="t('tax.assets.tableLabel', { year: overview.year })" tabindex="0">
            <table class="sheet tax-depreciation" :aria-label="t('tax.assets.tableLabel', { year: overview.year })">
              <thead>
                <tr>
                  <th scope="col">{{ t("tax.column.property") }}</th>
                  <th v-for="c in DEPRECIATION_COLUMNS" :key="c" scope="col" class="num">{{ t(`tax.assets.column.${c}`) }}</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="p in overview.depreciation.properties" :key="p.property" :class="propertyClass(p.property)" :style="propertyStyle(p.property)">
                  <td>{{ p.property || t("tax.noProperty") }}</td>
                  <td v-for="c in DEPRECIATION_COLUMNS" :key="c" class="num">{{ money(p[c]) }}</td>
                </tr>
              </tbody>
              <tfoot>
                <tr>
                  <td>{{ t("tax.total") }}</td>
                  <td v-for="c in DEPRECIATION_COLUMNS" :key="c" class="num">{{ money(overview.depreciation.total[c]) }}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        </section>

        <section>
          <h3>{{ t("tax.comparisonTitle") }}</h3>
          <p class="hint">{{ t("tax.comparisonHint") }}</p>
          <div class="table-wrap" role="region" :aria-label="t('tax.comparisonTitle')" tabindex="0">
            <table class="sheet tax-comparison" :aria-label="t('tax.comparisonTitle')">
              <thead>
                <tr>
                  <th scope="col">{{ t("tax.year") }} {{ overview.year }}</th>
                  <th scope="col" class="num">{{ t("tax.actual") }}</th>
                  <th scope="col" class="num">{{ t("tax.flatRate") }}</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>{{ t("tax.income") }}</td>
                  <td class="num">{{ money(overview.comparison.income) }}</td>
                  <td class="num">{{ money(overview.comparison.income) }}</td>
                </tr>
                <tr>
                  <td>{{ t("tax.expenses") }}</td>
                  <td class="num">{{ money(overview.comparison.actualExpenses) }}</td>
                  <td class="num">{{ money(overview.comparison.flatRateExpenses) }}</td>
                </tr>
              </tbody>
              <tfoot>
                <tr>
                  <td>{{ t("tax.base") }}</td>
                  <td class="num">{{ money(overview.comparison.actualBase) }}</td>
                  <td class="num">{{ money(overview.comparison.flatRateBase) }}</td>
                </tr>
              </tfoot>
            </table>
          </div>
          <p v-if="overview.comparison.capped" class="hint">{{ t("tax.capped", { cap: money(FLAT_RATE_RENTAL.cap) }) }}</p>
          <p v-if="overview.comparison.income <= 0" class="hint">{{ t("tax.noIncome", { year: overview.year }) }}</p>
          <p v-else-if="overview.comparison.better === 'equal'" class="ok">{{ t("tax.equal") }}</p>
          <p v-else class="ok">
            {{ t(overview.comparison.better === "actual" ? "tax.betterActual" : "tax.betterFlatRate", { difference: money(overview.comparison.difference) }) }}
          </p>
        </section>
      </template>

      <section v-if="skipped.length > 0 || skippedAssets.length > 0">
        <h3>{{ t("tax.skippedTitle") }}</h3>
        <ul>
          <li v-for="s in skipped" :key="s.rowNumber" class="error">{{ t(SKIP_KEYS[s.reason], { row: s.rowNumber }) }}</li>
          <li v-for="s in skippedAssets" :key="`assets-${s.rowNumber}`" class="error">{{ t(ASSET_SKIP_KEYS[s.reason], { row: s.rowNumber }) }}</li>
        </ul>
      </section>
    </template>
  </template>
</template>
