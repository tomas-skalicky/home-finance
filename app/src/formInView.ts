// A form opens above its list, often off screen when "Upravit" was chosen further down (SCN-FORM-IN-VIEW):
// bring it into view, and put the cursor in its first field once the field can be used.
import { type Ref, nextTick, onMounted, watch } from "vue";

const FIELDS = "input:not([type=checkbox]):not(:disabled), select:not(:disabled)";

// Whether a form starting at `top` (pixels from the top of the window) needs scrolling to: it starts
// above the window, under the navigation, or so low that little of it is seen.
export function needsScroll(top: number, windowHeight: number, navigationHeight: number): boolean {
  return top < navigationHeight || top > windowHeight / 2;
}

// `usable`: whether the fields are there and enabled, for a form that reads its choices first.
export function useFormInView(form: Ref<HTMLFormElement | null>, usable: () => boolean = () => true) {
  onMounted(() => {
    const element = form.value;
    if (!element) return;
    const navigation = document.querySelector(".app-nav")?.clientHeight ?? 0;
    if (needsScroll(element.getBoundingClientRect().top, window.innerHeight, navigation)) element.scrollIntoView({ block: "start" });
    let focused = false;
    watch(
      usable,
      async (now) => {
        if (!now || focused) return;
        focused = true;
        await nextTick();
        // Not when the owner has already gone to a field.
        if (!element.contains(document.activeElement)) element.querySelector<HTMLElement>(FIELDS)?.focus({ preventScroll: true });
      },
      { immediate: true },
    );
  });
}
