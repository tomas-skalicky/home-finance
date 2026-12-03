<script setup lang="ts">
import { Capacitor } from "@capacitor/core";
import { computed, onMounted, onUnmounted, ref, watchEffect } from "vue";
import { useI18n } from "vue-i18n";
import { PICK_FOR_APP_PARAM } from "./appLink";
import PickForApp from "./components/PickForApp.vue";
import { takeRedirectResult } from "./google/auth";
import { startSession, useSession } from "./session";
import AlertsView from "./views/AlertsView.vue";
import ListsView from "./views/ListsView.vue";
import OtherSheetsView from "./views/OtherSheetsView.vue";
import SettingsView from "./views/SettingsView.vue";
import SheetListView from "./views/SheetListView.vue";

const { t } = useI18n();
const { ready } = useSession();

// The Android app opens the web app in the phone's browser to pick a spreadsheet (see ADR-0005).
// Only that page uses redirect sign-in, so a redirect result also means "pick for the app".
const native = Capacitor.isNativePlatform();
const redirect = native ? null : takeRedirectResult();
const pickForApp = !native && (redirect !== null || new URLSearchParams(location.search).has(PICK_FOR_APP_PARAM));

const VIEWS = ["prijmy-vydaje", "pohledavky-zavazky", "upozorneni", "seznamy", "dalsi-listy", "nastaveni"] as const;
type View = (typeof VIEWS)[number];
const NAV_KEYS: Record<View, string> = {
  "prijmy-vydaje": "nav.incomeExpenses",
  "pohledavky-zavazky": "nav.receivablesPayables",
  upozorneni: "nav.alerts",
  seznamy: "nav.lists",
  "dalsi-listy": "nav.otherSheets",
  nastaveni: "nav.settings",
};

// The view lives in the URL hash, so the back button and bookmarks work on GitHub Pages.
function viewFromHash(): View | null {
  const name = location.hash.replace(/^#\/?/, "");
  return VIEWS.includes(name as View) ? (name as View) : null;
}
// Without a view in the URL: the lists once there is something to show, otherwise settings.
const defaultView = (): View => (ready.value ? "prijmy-vydaje" : "nastaveni");
const view = ref<View>(viewFromHash() ?? defaultView());
const onHashChange = () => (view.value = viewFromHash() ?? defaultView());
const title = computed(() => t(NAV_KEYS[view.value]));
watchEffect(() => (document.title = pickForApp ? t("app.title") : `${title.value} – ${t("app.title")}`));

onMounted(() => {
  window.addEventListener("hashchange", onHashChange);
  if (!pickForApp) void startSession();
});
onUnmounted(() => window.removeEventListener("hashchange", onHashChange));
</script>

<template>
  <PickForApp v-if="pickForApp" :redirect="redirect" />
  <template v-else>
    <header class="app-header">
      <div class="app-title">
        <h1>{{ t("app.title") }}</h1>
        <p class="hint">{{ t("app.subtitle") }}</p>
      </div>
      <nav :aria-label="t('nav.label')">
        <a
          v-for="name in VIEWS"
          :key="name"
          :href="`#/${name}`"
          :aria-current="view === name ? 'page' : undefined"
        >
          {{ t(NAV_KEYS[name]) }}
        </a>
      </nav>
    </header>
    <main>
      <SettingsView v-if="view === 'nastaveni'" />
      <SheetListView v-else-if="view === 'prijmy-vydaje'" :title="title" sheet="incomeExpenses" />
      <SheetListView v-else-if="view === 'pohledavky-zavazky'" :title="title" sheet="receivablesPayables" />
      <ListsView v-else-if="view === 'seznamy'" :title="title" />
      <OtherSheetsView v-else-if="view === 'dalsi-listy'" :title="title" />
      <AlertsView v-else :title="title" />
    </main>
  </template>
</template>
