import { describe, expect, it } from "vitest";
import { nextTick, ref } from "vue";
import { useSelection } from "./selection";

// covers: SCN-BULK-DELETE
describe("selection", () => {
  it("selects single records and the whole page, and lets the page go again", () => {
    const listed = ref([1, 2, 3, 4, 5]);
    const visible = ref([4, 5]);
    const selection = useSelection(listed, visible);
    selection.toggle(1);
    expect(selection.someVisible.value).toBe(false);
    selection.toggle(4);
    expect(selection.someVisible.value).toBe(true);
    selection.toggleVisible();
    expect(selection.allVisible.value).toBe(true);
    expect(selection.keys.value).toEqual([1, 4, 5]);
    selection.toggleVisible();
    expect(selection.keys.value).toEqual([1]);
    selection.toggle(1);
    expect(selection.count.value).toBe(0);
  });

  it("lets go of records that leave the list, so nothing unseen is deleted", async () => {
    const listed = ref([1, 2, 3]);
    const selection = useSelection(listed, ref([1, 2, 3]));
    selection.toggleVisible();
    listed.value = [2];
    await nextTick();
    expect(selection.keys.value).toEqual([2]);
    expect(selection.count.value).toBe(1);
    selection.clear();
    expect(selection.count.value).toBe(0);
  });

  it("has no page to select when the page is empty", () => {
    const selection = useSelection(ref<number[]>([]), ref<number[]>([]));
    expect(selection.allVisible.value).toBe(false);
    expect(selection.someVisible.value).toBe(false);
  });
});
