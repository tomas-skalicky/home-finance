// Records picked for deleting several at once (SCN-BULK-DELETE), by a key that names a record in
// the list as loaded (its row number). A record that leaves the list (a filter hides it, it is gone
// after loading again) leaves the selection too, so nothing unseen is deleted. A list that is
// loaded again clears its selection itself: the same row number may be another record by then.
import { type Ref, computed, ref, watch } from "vue";

export type Selection<K> = ReturnType<typeof useSelection<K>>;

// `listed`: the keys of the records the list holds after filtering; `visible`: those on this page.
export function useSelection<K>(listed: Ref<readonly K[]>, visible: Ref<readonly K[]>) {
  const selected = ref(new Set<K>()) as Ref<Set<K>>;
  const isSelected = (key: K) => selected.value.has(key);

  function set(keys: Iterable<K>) {
    selected.value = new Set(keys);
  }

  function toggle(key: K) {
    const next = new Set(selected.value);
    if (!next.delete(key)) next.add(key);
    selected.value = next;
  }

  const allVisible = computed(() => visible.value.length > 0 && visible.value.every(isSelected));
  const someVisible = computed(() => !allVisible.value && visible.value.some(isSelected));

  // The checkbox in the header: selects the page, or lets it go when it is all selected.
  function toggleVisible() {
    if (allVisible.value) {
      const page = new Set(visible.value);
      set([...selected.value].filter((key) => !page.has(key)));
    } else set([...selected.value, ...visible.value]);
  }

  watch(listed, (keys) => {
    const kept = new Set(keys);
    if ([...selected.value].some((key) => !kept.has(key))) set([...selected.value].filter((key) => kept.has(key)));
  });

  return {
    // In the order of the list.
    keys: computed(() => listed.value.filter(isSelected)),
    count: computed(() => selected.value.size),
    isSelected,
    toggle,
    allVisible,
    someVisible,
    toggleVisible,
    clear: () => set([]),
  };
}
