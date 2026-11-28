import { onUnmounted, ref, watch, type Ref } from "vue";

/**
 * How many layers inside the dock currently own Escape: an open popover,
 * dialog or drawer. The dock collapses on Escape only when none is open, so
 * dismissing a menu does not also hide the conversation behind it.
 */
const openLayers = ref(0);

/** Registers a toggleable layer inside the dock for as long as it is mounted. */
export function useEscapeLayer(open: Ref<boolean>): void {
  watch(open, (isOpen) => {
    openLayers.value += isOpen ? 1 : -1;
  });
  onUnmounted(() => {
    if (open.value) openLayers.value -= 1;
  });
}

export function escapeOwnedByLayer(): boolean {
  return openLayers.value > 0;
}
