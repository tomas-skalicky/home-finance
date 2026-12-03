// Pagination of the sheet lists: page sizes 10, 20, 50 and 100, and by default the last page with
// 10 rows, because the newest rows are at the bottom of a sheet. Pages are counted from the end, so
// the last page always holds the newest full page of rows (rows 2–11 of 11) and only the first page
// may be shorter. A list that grows (a row was added) keeps showing its last page while the owner is
// on it; a list that shrinks keeps the page in range.
import { type Ref, computed, ref, watch } from "vue";

export const PAGE_SIZES = [10, 20, 50, 100] as const;
export type PageSize = (typeof PAGE_SIZES)[number];
export const DEFAULT_PAGE_SIZE: PageSize = 10;

// At least one page, also for an empty list.
export function pageCount(total: number, size: number): number {
  return Math.max(1, Math.ceil(total / size));
}

export function clampPage(page: number, total: number, size: number): number {
  return Math.min(Math.max(1, Math.floor(page)), pageCount(total, size));
}

// 1-based numbers of the first and last item on a 1-based page, counted from the end: with 25 items
// and 10 per page, page 3 is 16–25 and page 1 is 1–5; 0–0 for an empty list.
export function pageRange(total: number, page: number, size: number): { first: number; last: number } {
  if (total === 0) return { first: 0, last: 0 };
  const current = clampPage(page, total, size);
  const last = total - (pageCount(total, size) - current) * size;
  return { first: Math.max(1, last - size + 1), last };
}

// The items of a 1-based page.
export function pageItems<T>(items: readonly T[], page: number, size: number): T[] {
  const { first, last } = pageRange(items.length, page, size);
  return items.slice(Math.max(0, first - 1), last);
}

export type Pagination<T> = ReturnType<typeof usePagination<T>>;

export function usePagination<T>(items: Ref<readonly T[]>) {
  const size = ref<PageSize>(DEFAULT_PAGE_SIZE);
  const page = ref(Number.POSITIVE_INFINITY);
  // Stays on the last page as the list grows, until the owner goes to another page.
  const followLast = ref(true);

  const total = computed(() => items.value.length);
  const count = computed(() => pageCount(total.value, size.value));
  const current = computed(() => (followLast.value ? count.value : clampPage(page.value, total.value, size.value)));
  const visible = computed(() => pageItems(items.value, current.value, size.value));
  const range = computed(() => pageRange(total.value, current.value, size.value));

  function goTo(target: number) {
    page.value = clampPage(target, total.value, size.value);
    followLast.value = page.value === count.value;
  }

  // Back to the default: the last page (the newest rows).
  function goLast() {
    followLast.value = true;
    page.value = count.value;
  }

  function setSize(next: PageSize) {
    size.value = next;
    goLast();
  }

  // A shorter list (deleted rows) must not leave the owner on a page that no longer exists.
  watch(count, (n) => {
    if (!followLast.value && page.value > n) goTo(n);
  });

  return { size, current, count, total, visible, range, goTo, goLast, setSize };
}
