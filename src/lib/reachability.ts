import { ref } from "vue";

/**
 * Whether Archie itself answered the last request. A restart of the binary is
 * served by whatever sits in front of it, so the answer is a bare status: one
 * message in the shell explains that better than one per panel, and the panels
 * stay quiet until it is back.
 */
export const unreachable = ref(false);

export function noteReachability(reached: boolean): void {
  unreachable.value = !reached;
}
