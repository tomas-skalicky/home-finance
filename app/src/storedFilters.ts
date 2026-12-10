// The column filters of one list, remembered on this device across restarts (SCN-COLUMN-FILTER).
// Only what was chosen or typed as a filter is stored, never a row: the one exception to ADR-0001's
// "no browser storage of records".
import { type Ref, computed, ref, watch } from "vue";
import type { Filters } from "./columnFilters";

const PREFIX = "home-finance.filters.";

function load(key: string): Filters {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(PREFIX + key) ?? "{}");
    return value !== null && typeof value === "object" ? (value as Filters) : {};
  } catch {
    return {};
  }
}

export function useStoredFilters(key: Ref<string>) {
  const filters = ref<Filters>({});
  watch(key, (next) => (filters.value = load(next)), { immediate: true });
  return computed<Filters>({
    get: () => filters.value,
    set(next) {
      filters.value = next;
      try {
        if (Object.keys(next).length > 0) localStorage.setItem(PREFIX + key.value, JSON.stringify(next));
        else localStorage.removeItem(PREFIX + key.value);
      } catch {
        // Storage can be unavailable; the filters still work for this visit.
      }
    },
  });
}
