<script setup lang="ts">
// The operations on one record, behind a button with three lines at the end of the record
// (SCN-ROW-MENU). The items are the slot's buttons, each with role="menuitem". The menu opens below
// the button (above it near the bottom of the window) and is moved to <body>, so neither a
// scrolling table nor a sticky column cuts it off; it follows the button when the page or the
// table scrolls. A click on an item or outside the menu, Escape, Tab, or the button scrolling out
// of view closes it; arrow keys move between the items.
import { nextTick, onBeforeUnmount, ref } from "vue";

const props = defineProps<{ label: string; disabled?: boolean }>();

const open = ref(false);
const trigger = ref<HTMLButtonElement | null>(null);
const menu = ref<HTMLElement | null>(null);
const position = ref<{ top: string; right: string }>({ top: "0px", right: "0px" });

const GAP = 4;

const items = () => [...(menu.value?.querySelectorAll<HTMLElement>('[role="menuitem"]:not(:disabled)') ?? [])];

function place() {
  const button = trigger.value?.getBoundingClientRect();
  if (!button) return;
  const height = menu.value?.offsetHeight ?? 0;
  const below = button.bottom + GAP;
  const top = below + height > window.innerHeight && button.top - GAP - height >= 0 ? button.top - GAP - height : below;
  position.value = { top: `${top}px`, right: `${Math.max(GAP, window.innerWidth - button.right)}px` };
}

function onOutside(event: Event) {
  const target = event.target as Node | null;
  if (target && (menu.value?.contains(target) || trigger.value?.contains(target))) return;
  close(false);
}

// Scrolling (also the scroll a tap itself may cause) moves the menu with its button.
function onViewportChange() {
  const button = trigger.value?.getBoundingClientRect();
  if (!button || button.bottom < 0 || button.top > window.innerHeight) close(false);
  else place();
}

// Before the item's own handler: a confirmation it opens gives the focus back to what has it now, and
// the item itself is gone by then (ConfirmDialog.vue).
function onItemChosen(event: Event) {
  const target = event.target as HTMLElement | null;
  if (target && menu.value?.contains(target) && target.closest('[role="menuitem"]')) trigger.value?.focus({ preventScroll: true });
}

// A click on an item runs its own handler first, then closes the menu here. A native listener:
// Vue's own skips an event as old as the listener when the page's clock stands still (tests).
function onItemClick(event: Event) {
  const target = event.target as HTMLElement | null;
  if (target && menu.value?.contains(target) && target.closest('[role="menuitem"]')) close(false);
}

function listen(on: boolean) {
  const method = on ? "addEventListener" : "removeEventListener";
  document[method]("pointerdown", onOutside, true);
  document[method]("click", onItemChosen, true);
  document[method]("click", onItemClick);
  window[method]("scroll", onViewportChange, true);
  window[method]("resize", onViewportChange);
}

async function show() {
  if (props.disabled) return;
  open.value = true;
  listen(true);
  await nextTick();
  place();
  items()[0]?.focus();
}

function close(focusTrigger: boolean) {
  if (!open.value) return;
  open.value = false;
  listen(false);
  if (focusTrigger) trigger.value?.focus();
}

const toggle = () => (open.value ? close(false) : void show());

function onKey(event: KeyboardEvent) {
  const all = items();
  const at = all.indexOf(document.activeElement as HTMLElement);
  const move = (index: number) => {
    event.preventDefault();
    all[(index + all.length) % all.length]?.focus();
  };
  if (event.key === "Escape") {
    event.preventDefault();
    close(true);
  } else if (event.key === "Tab") close(false);
  else if (event.key === "ArrowDown") move(at + 1);
  else if (event.key === "ArrowUp") move(at - 1);
  else if (event.key === "Home") move(0);
  else if (event.key === "End") move(all.length - 1);
}

onBeforeUnmount(() => listen(false));
</script>

<template>
  <button
    ref="trigger"
    type="button"
    class="row-menu-trigger"
    :aria-label="label"
    :title="label"
    aria-haspopup="menu"
    :aria-expanded="open ? 'true' : 'false'"
    :disabled="disabled"
    @click="toggle"
    @keydown.down.prevent="show"
  >
    <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" focusable="false">
      <path d="M2 4h12M2 8h12M2 12h12" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" fill="none" />
    </svg>
  </button>
  <Teleport to="body">
    <div v-if="open" ref="menu" role="menu" class="row-menu" :aria-label="label" :style="position" @keydown="onKey">
      <slot />
    </div>
  </Teleport>
</template>
