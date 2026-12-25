<script setup lang="ts">
import { Capacitor } from "@capacitor/core";
import { computed, nextTick, onMounted, onUnmounted, ref, watch, watchEffect } from "vue";
import { useI18n } from "vue-i18n";
import { PICK_FOR_APP_PARAM } from "./appLink";
import AppBrand from "./components/AppBrand.vue";
import PickForApp from "./components/PickForApp.vue";
import { takeRedirectResult } from "./google/auth";
import { startSession, useSession } from "./session";
import AlertsView from "./views/AlertsView.vue";
import ListsView from "./views/ListsView.vue";
import OtherSheetsView from "./views/OtherSheetsView.vue";
import OverviewView from "./views/OverviewView.vue";
import SettingsView from "./views/SettingsView.vue";
import SheetListView from "./views/SheetListView.vue";
import TaxOverviewView from "./views/TaxOverviewView.vue";
import TemplatesView from "./views/TemplatesView.vue";

const { t } = useI18n();
const { ready } = useSession();

// The Android app opens the web app in the phone's browser to pick a spreadsheet (see ADR-0005).
// Only that page uses redirect sign-in, so a redirect result also means "pick for the app".
const native = Capacitor.isNativePlatform();
const redirect = native ? null : takeRedirectResult();
const pickForApp = !native && (redirect !== null || new URLSearchParams(location.search).has(PICK_FOR_APP_PARAM));

const VIEWS = [
  "prehled",
  "prijmy-vydaje",
  "pohledavky-zavazky",
  "opakovane-polozky",
  "upozorneni",
  "danovy-prehled",
  "seznamy",
  "dalsi-listy",
  "nastaveni",
] as const;
type View = (typeof VIEWS)[number];
const NAV_KEYS: Record<View, string> = {
  prehled: "nav.overview",
  "prijmy-vydaje": "nav.incomeExpenses",
  "pohledavky-zavazky": "nav.receivablesPayables",
  "opakovane-polozky": "nav.templates",
  upozorneni: "nav.alerts",
  "danovy-prehled": "nav.tax",
  seznamy: "nav.lists",
  "dalsi-listy": "nav.otherSheets",
  nastaveni: "nav.settings",
};

// Icons of the navigation (24×24 outline paths, drawn with the text colour).
const NAV_ICONS: Record<View, string> = {
  prehled: "M3 11l9-8 9 8M5 9.5V20h5v-6h4v6h5V9.5",
  "prijmy-vydaje": "M7 20V4M3 8l4-4 4 4M17 4v16M13 16l4 4 4-4",
  "pohledavky-zavazky": "M14 3H6a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8zM14 3v5h5M9 13h6M9 17h4",
  "opakovane-polozky": "M17 2l4 4-4 4M3 11V9a4 4 0 0 1 4-4h14M7 22l-4-4 4-4M21 13v2a4 4 0 0 1-4 4H3",
  upozorneni: "M6 9a6 6 0 1 1 12 0c0 6 3 8 3 8H3s3-2 3-8M10.3 21a2 2 0 0 0 3.4 0",
  "danovy-prehled": "M3 21h18M7 17v-5M12 17V6M17 17v-8",
  seznamy: "M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01",
  "dalsi-listy": "M4 4h7v7H4zM13 4h7v7h-7zM13 13h7v7h-7zM4 13h7v7H4z",
  nastaveni: "M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6",
};

// The view lives in the URL hash, so the back button and bookmarks work on GitHub Pages.
function viewFromHash(): View | null {
  const name = location.hash.replace(/^#\/?/, "");
  return VIEWS.includes(name as View) ? (name as View) : null;
}
// Without a view in the URL: the overview once there is something to show, otherwise settings.
const defaultView = (): View => (ready.value ? "prehled" : "nastaveni");
const view = ref<View>(viewFromHash() ?? defaultView());
const onHashChange = () => (view.value = viewFromHash() ?? defaultView());
// Opened without a view in the URL (also the Android app), the app starts on settings, as signing in
// always takes a click, and goes on to the overview after it.
watch(ready, (now) => {
  if (now && viewFromHash() === null) location.hash = "#/prehled";
});
const title = computed(() => t(NAV_KEYS[view.value]));
watchEffect(() => (document.title = pickForApp ? t("app.title") : `${title.value} – ${t("app.title")}`));

// On a phone the tabs scroll sideways: keep the current one in view.
const navScroller = ref<HTMLElement | null>(null);
function revealCurrentTab() {
  const scroller = navScroller.value;
  const current = scroller?.querySelector<HTMLElement>('[aria-current="page"]');
  if (!scroller || !current) return;
  scroller.scrollLeft = current.offsetLeft - (scroller.clientWidth - current.offsetWidth) / 2;
}
watch(view, () => void nextTick(revealCurrentTab));

onMounted(() => {
  revealCurrentTab();
  window.addEventListener("hashchange", onHashChange);
  if (!pickForApp) void startSession();
});
onUnmounted(() => window.removeEventListener("hashchange", onHashChange));
</script>

<template>
  <PickForApp v-if="pickForApp" :redirect="redirect" />
  <template v-else>
    <header class="app-header">
      <AppBrand subtitle />
    </header>
    <nav class="app-nav" :aria-label="t('nav.label')">
      <div ref="navScroller" class="app-nav-inner">
        <a v-for="name in VIEWS" :key="name" :href="`#/${name}`" :aria-current="view === name ? 'page' : undefined">
          <svg class="icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path :d="NAV_ICONS[name]" /></svg>
          {{ t(NAV_KEYS[name]) }}
        </a>
      </div>
    </nav>
    <main>
      <SettingsView v-if="view === 'nastaveni'" />
      <OverviewView v-else-if="view === 'prehled'" :title="title" />
      <SheetListView v-else-if="view === 'prijmy-vydaje'" :title="title" sheet="incomeExpenses" />
      <SheetListView v-else-if="view === 'pohledavky-zavazky'" :title="title" sheet="receivablesPayables" />
      <TemplatesView v-else-if="view === 'opakovane-polozky'" :title="title" />
      <TaxOverviewView v-else-if="view === 'danovy-prehled'" :title="title" />
      <ListsView v-else-if="view === 'seznamy'" :title="title" />
      <OtherSheetsView v-else-if="view === 'dalsi-listy'" :title="title" />
      <AlertsView v-else :title="title" />
    </main>
  </template>
</template>
