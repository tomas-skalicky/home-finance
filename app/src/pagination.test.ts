import { describe, expect, it } from "vitest";
import { nextTick, ref } from "vue";
import { DEFAULT_PAGE_SIZE, PAGE_SIZES, clampPage, pageCount, pageItems, pageRange, usePagination } from "./pagination";

const numbers = (n: number) => Array.from({ length: n }, (_, i) => i + 1);

// covers: SCN-PAGINATION
describe("pagination", () => {
  it("offers 10, 20, 50 and 100 rows per page, 10 by default", () => {
    expect(PAGE_SIZES).toEqual([10, 20, 50, 100]);
    expect(DEFAULT_PAGE_SIZE).toBe(10);
  });

  it("counts pages, at least one", () => {
    expect(pageCount(0, 10)).toBe(1);
    expect(pageCount(10, 10)).toBe(1);
    expect(pageCount(11, 10)).toBe(2);
    expect(clampPage(5, 11, 10)).toBe(2);
    expect(clampPage(0, 11, 10)).toBe(1);
  });

  it("counts pages from the end: the last page is full, the first may be short", () => {
    expect(pageItems(numbers(25), 3, 10)).toEqual(numbers(10).map((n) => n + 15));
    expect(pageRange(25, 2, 10)).toEqual({ first: 6, last: 15 });
    expect(pageItems(numbers(25), 1, 10)).toEqual([1, 2, 3, 4, 5]);
    expect(pageRange(20, 1, 10)).toEqual({ first: 1, last: 10 });
    expect(pageRange(0, 1, 10)).toEqual({ first: 0, last: 0 });
  });

  it("starts on the last page with 10 rows: the newest", () => {
    const pagination = usePagination(ref(numbers(23)));
    expect(pagination.current.value).toBe(3);
    expect(pagination.visible.value).toEqual(numbers(10).map((n) => n + 13));
    expect(pagination.range.value).toEqual({ first: 14, last: 23 });
  });

  it("follows a growing list on its last page, but not from another page", async () => {
    const items = ref(numbers(20));
    const pagination = usePagination(items);
    items.value = numbers(21);
    expect(pagination.visible.value).toEqual(numbers(10).map((n) => n + 11));
    pagination.goTo(1);
    items.value = numbers(35);
    await nextTick();
    expect(pagination.current.value).toBe(1);
  });

  it("keeps the page in range when the list shrinks", async () => {
    const items = ref(numbers(30));
    const pagination = usePagination(items);
    pagination.goTo(2);
    items.value = numbers(12);
    await nextTick();
    expect(pagination.current.value).toBe(2);
    expect(pagination.visible.value).toEqual(numbers(10).map((n) => n + 2));
  });

  it("goes back to the last page when the page size changes", () => {
    const pagination = usePagination(ref(numbers(120)));
    pagination.goTo(1);
    pagination.setSize(50);
    expect(pagination.current.value).toBe(3);
    expect(pagination.visible.value).toEqual(numbers(50).map((n) => n + 70));
  });
});
