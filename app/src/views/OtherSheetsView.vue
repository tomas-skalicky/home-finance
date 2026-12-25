<script setup lang="ts">
// Every sheet of the spreadsheet that has no page of its own: the owner picks one and gets the same
// list as for the other sheets (search, pages, add, edit, delete), without rules. The header row is
// guessed from the sheet's top rows when it is picked (guessHeaderRow: a title above the table, as on
// "Zásoby a majetek", is passed over), and the owner can pick another.
import { ALERTS, DEFAULT_HEADER_ROW_NUMBER, INCOME_EXPENSES, LISTS, RECEIVABLES_PAYABLES, TEMPLATES } from "@home-finance/rules";
import { computed, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import SessionError from "../components/SessionError.vue";
import { a1Range, getSheetTitles, getValues } from "../google/sheets";
import { HEADER_SCAN_ROWS, guessHeaderRow } from "../headerRow";
import { useReloadAfterSignIn, useSession } from "../session";
import SheetListView from "./SheetListView.vue";

defineProps<{ title: string }>();

// Sheets with a page of their own.
const DEDICATED = new Set<string>([INCOME_EXPENSES.sheetName, RECEIVABLES_PAYABLES.sheetName, LISTS.sheetName, ALERTS.sheetName, TEMPLATES.sheetName]);

const { t } = useI18n();
const { ready, showData, spreadsheet, spreadsheetVersion, busy, error, run, withToken } = useSession();

const titles = ref<string[] | null>(null);
const chosen = ref<string>("");
const headerRowText = ref(String(DEFAULT_HEADER_ROW_NUMBER));
const headerRowNumber = computed(() => {
  const n = Number(headerRowText.value);
  return Number.isInteger(n) && n >= 1 ? n : null;
});
// The sheet whose header row has been guessed (or is being guessed); its list is shown only once it
// has been, so the list is not read twice.
const guessedFor = ref<string | null>(null);
let guessing: string | null = null;
const listShown = computed(() => chosen.value !== "" && guessedFor.value === chosen.value && headerRowNumber.value !== null);

const stale = useReloadAfterSignIn(load);

async function guess(id: string, name: string) {
  guessing = name;
  guessedFor.value = null;
  stale.value = true;
  try {
    const top = await withToken((accessToken) => getValues(accessToken, id, a1Range(name, `A1:ZZ${HEADER_SCAN_ROWS}`))).catch(() => [] as string[][]);
    // Without a sign-in nothing was read: guessed again after the next one.
    if (chosen.value !== name || !ready.value) return;
    headerRowText.value = String(guessHeaderRow(top));
    guessedFor.value = name;
    stale.value = false;
  } finally {
    if (guessing === name) guessing = null;
  }
}

function load() {
  stale.value = true;
  if (!ready.value || !spreadsheet.value) return;
  const id = spreadsheet.value.id;
  void run(async () => {
    const all = await withToken((accessToken) => getSheetTitles(accessToken, id));
    titles.value = all.filter((title) => !DEDICATED.has(title));
    if (!titles.value.includes(chosen.value)) chosen.value = titles.value[0] ?? "";
    if (chosen.value) await guess(id, chosen.value);
    else stale.value = false;
  });
}

// The owner picks another sheet.
function onChosen(name: string) {
  if (!name || !spreadsheet.value || guessing === name || guessedFor.value === name) return;
  const id = spreadsheet.value.id;
  void run(() => guess(id, name));
}

watch(spreadsheetVersion, load, { immediate: true });
watch(chosen, onChosen);
</script>

<template>
  <h2>{{ title }}</h2>

  <SessionError v-if="!showData" :error="error" />
  <p v-if="!showData" class="hint">
    {{ t("errors.needSpreadsheet") }} <a href="#/nastaveni">{{ t("nav.settings") }}</a>
  </p>

  <template v-else>
    <p class="hint">{{ t("otherSheets.intro") }}</p>
    <!-- The list below shows errors itself. -->
    <SessionError v-if="!listShown" :error="error" />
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
    <SheetListView v-if="listShown" :title="chosen" :sheet="null" nested :sheet-name="chosen" :header-row-number="headerRowNumber!" />
  </template>
</template>
