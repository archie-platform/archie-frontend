import { onUnmounted, ref } from "vue";

/**
 * Opens a topbar crumb's menu on hover as well as on click. Closing waits a
 * moment so the pointer can cross from the crumb to the menu. While the pointer
 * is on the trigger, the menu's own close request is ignored, so a click on a
 * crumb the hover already opened does not snap it shut. Use with
 * `:modal="false"`: a modal menu blocks the pointer events this relies on.
 * Touch and pen pointers are ignored: a tap fires enter and leave around its
 * click, and the leave would shut the menu the click just opened.
 */
export function useHoverOpen(closeDelay = 150) {
  const open = ref(false);
  let overTrigger = false;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const mouse = (event?: PointerEvent) => !event || event.pointerType === "mouse";

  function enter(event?: PointerEvent): void {
    if (!mouse(event)) return;
    clearTimeout(timer);
    open.value = true;
  }
  function leave(event?: PointerEvent): void {
    if (!mouse(event)) return;
    clearTimeout(timer);
    timer = setTimeout(() => (open.value = false), closeDelay);
  }
  function enterTrigger(event: PointerEvent): void {
    if (!mouse(event)) return;
    overTrigger = true;
    enter();
  }
  function leaveTrigger(event: PointerEvent): void {
    if (!mouse(event)) return;
    overTrigger = false;
    leave();
  }
  function update(value: boolean): void {
    if (!value && overTrigger) return;
    open.value = value;
  }
  onUnmounted(() => clearTimeout(timer));

  return { open, enter, leave, enterTrigger, leaveTrigger, update };
}
