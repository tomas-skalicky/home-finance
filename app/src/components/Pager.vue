<script setup lang="ts" generic="T">
// Page controls for a list: first, previous, page n of m, next, last, and the page size.
import { useI18n } from "vue-i18n";
import { PAGE_SIZES, type PageSize, type Pagination } from "../pagination";

const props = defineProps<{ pagination: Pagination<T>; label: string }>();
const { t } = useI18n();

function onSize(event: Event) {
  props.pagination.setSize(Number((event.target as HTMLSelectElement).value) as PageSize);
}
</script>

<template>
  <div class="pager" role="group" :aria-label="label">
    <button type="button" :disabled="pagination.current.value <= 1" :aria-label="t('pager.first')" @click="pagination.goTo(1)">«</button>
    <button type="button" :disabled="pagination.current.value <= 1" :aria-label="t('pager.previous')" @click="pagination.goTo(pagination.current.value - 1)">
      ‹
    </button>
    <span class="pager-status" aria-live="polite">
      {{ t("pager.page", { page: pagination.current.value, pages: pagination.count.value }) }}
      <span class="hint"
        >({{ t("pager.range", { first: pagination.range.value.first, last: pagination.range.value.last, total: pagination.total.value }) }})</span
      >
    </span>
    <button
      type="button"
      :disabled="pagination.current.value >= pagination.count.value"
      :aria-label="t('pager.next')"
      @click="pagination.goTo(pagination.current.value + 1)"
    >
      ›
    </button>
    <button type="button" :disabled="pagination.current.value >= pagination.count.value" :aria-label="t('pager.last')" @click="pagination.goLast()">»</button>
    <label class="pager-size">
      {{ t("pager.size") }}
      <select :value="pagination.size.value" @change="onSize">
        <option v-for="size in PAGE_SIZES" :key="size" :value="size">{{ size }}</option>
      </select>
    </label>
  </div>
</template>
