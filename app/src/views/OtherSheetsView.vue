<script setup lang="ts">
// Every sheet of the spreadsheet that has no page of its own: the owner picks one and gets the same
// list as for the other sheets (search, pages, add, edit, delete), without rules. The header row is
// row 1 unless the owner picks another (the record sheets have titles above their header).
import { ALERTS, DEFAULT_HEADER_ROW_NUMBER, INCOME_EXPENSES, LISTS, RECEIVABLES_PAYABLES, TEMPLATES } from "@home-finance/rules";
import { computed, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import SessionError from "../components/SessionError.vue";
import { getSheetTitles } from "../google/sheets";
import { useSession } from "../session";
import SheetListView from "./SheetListView.vue";

defineProps<{ title: string }>();

// Sheets with a page of their own.
const DEDICATED = new Set<string>([INCOME_EXPENSES.sheetName, RECEIVABLES_PAYABLES.sheetName, LISTS.sheetName, ALERTS.sheetName, TEMPLATES.sheetName]);

const { t } = useI18n();
const { ready, spreadsheet, spreadsheetVersion, token, busy, error, run, withToken } = useSession();

const titles = ref<string[] | null>(null);
const chosen = ref<string>("");
const headerRowText = ref(String(DEFAULT_HEADER_ROW_NUMBER));
const headerRowNumber = computed(() => {
  const n = Number(headerRowText.value);
  return Number.isInteger(n) && n >= 1 ? n : null;
});

function load() {
  if (!ready.value || !spreadsheet.value) return;
  const id = spreadsheet.value.id;
  void run(async () => {
    const all = await withToken((accessToken) => getSheetTitles(accessToken, id));
    titles.value = all.filter((title) => !DEDICATED.has(title));
    if (!titles.value.includes(chosen.value)) chosen.value = titles.value[0] ?? "";
  });
}

watch([() => token.value !== null, spreadsheetVersion], load, { immediate: true });
</script>

<template>
  <h2>{{ title }}</h2>

  <SessionError v-if="!ready" :error="error" />
  <p v-if="!ready" class="hint">
    {{ t("errors.needSpreadsheet") }} <a href="#/nastaveni">{{ t("nav.settings") }}</a>
  </p>

  <template v-else>
    <p class="hint">{{ t("otherSheets.intro") }}</p>
    <SessionError v-if="titles === null" :error="error" />
    <p v-if="titles !== null && titles.length === 0" class="hint">{{ t("otherSheets.none") }}</p>
    <div v-else-if="titles !== null" class="fields sheet-choice">
      <label>
        <span>{{ t("otherSheets.sheet") }}</span>
        <select v-model="chosen" :disabled="busy">
          <option v-for="name in titles" :key="name" :value="name">{{ name }}</option>
        </select>
      </label>
      <label>
        <span>{{ t("otherSheets.headerRow") }}</span>
        <input v-model="headerRowText" type="text" inputmode="numeric" :aria-invalid="headerRowNumber === null ? 'true' : undefined" />
        <small v-if="headerRowNumber === null" class="error">{{ t("otherSheets.invalidHeaderRow") }}</small>
      </label>
    </div>
    <!-- The list's own heading names the sheet. -->
    <SheetListView v-if="chosen && headerRowNumber !== null" :title="chosen" :sheet="null" nested :sheet-name="chosen" :header-row-number="headerRowNumber" />
  </template>
</template>
