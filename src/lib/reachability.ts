import { ref, type Ref } from "vue";

export interface ReachabilityFailure {
  kind: "network" | "http";
  status: number;
  endpoint: string;
  message: string;
  at: number;
}

/**
 * Whether Archie itself answered the last request. A restart of the binary is
 * served by whatever sits in front of it, so the answer is a bare status: one
 * message in the shell explains that better than one per panel, and the panels
 * stay quiet until it is back.
 */
export const unreachable = ref(false);
export const lastFailure = ref<ReachabilityFailure | null>(null);

export function noteReachability(reached: boolean, failure?: ReachabilityFailure): void {
  unreachable.value = !reached;
  lastFailure.value = reached ? null : (failure ?? lastFailure.value);
}

export function formatFailureKind(failure: ReachabilityFailure | null): string {
  if (!failure) return "Unknown error";
  if (failure.kind === "network" || failure.status === 0) return "Network error";
  return `HTTP ${failure.status}`;
}

export const RECONNECT_BACKOFF_STEPS_MS = [2000, 4000, 8000, 15000] as const;

export function reconnectBackoffMs(attempt: number): number {
  const index = Math.max(0, Math.min(attempt, RECONNECT_BACKOFF_STEPS_MS.length - 1));
  return RECONNECT_BACKOFF_STEPS_MS[index];
}

export interface OrgCrumbCandidate {
  id: string;
  name?: string | null;
  slug?: string | null;
}

/**
 * Returns the active organisation label for the breadcrumb bar, or an empty
 * string when no organisation has loaded so the shell omits the segment and its
 * trailing separator instead of rendering a double chevron.
 */
export function resolveOrgCrumb(
  orgs: readonly OrgCrumbCandidate[],
  homeOrg: string,
  activeOrg: OrgCrumbCandidate | null,
): string {
  const target = (homeOrg ? orgs.find((o) => o.id === homeOrg) : undefined) ?? activeOrg ?? undefined;
  const label = target?.name?.trim() || target?.slug?.trim() || "";
  return label;
}

export interface ReconnectControllerOptions {
  probe: () => Promise<boolean>;
  onRecovered: () => void | Promise<void>;
  setTimeoutFn?: typeof setTimeout;
  clearTimeoutFn?: typeof clearTimeout;
  setIntervalFn?: typeof setInterval;
  clearIntervalFn?: typeof clearInterval;
  nowFn?: () => number;
}

export interface ReconnectController {
  retryInSeconds: Ref<number>;
  retrying: Ref<boolean>;
  active: Ref<boolean>;
  attempt: Ref<number>;
  start: () => void;
  retryNow: () => Promise<boolean>;
  stop: () => void;
}

/**
 * Polls a health probe with bounded backoff (2s → 4s → 8s → 15s max), exposes
 * a 1-second countdown for operator feedback, prevents overlapping probes, and
 * clears every timer on stop or recovery.
 */
export function createReconnectController(options: ReconnectControllerOptions): ReconnectController {
  const setTimeoutFn = options.setTimeoutFn ?? setTimeout;
  const clearTimeoutFn = options.clearTimeoutFn ?? clearTimeout;
  const setIntervalFn = options.setIntervalFn ?? setInterval;
  const clearIntervalFn = options.clearIntervalFn ?? clearInterval;
  const nowFn = options.nowFn ?? (() => Date.now());

  const retryInSeconds = ref(0);
  const retrying = ref(false);
  const active = ref(false);
  const attempt = ref(0);

  let retryTimer: ReturnType<typeof setTimeout> | undefined;
  let countdownTimer: ReturnType<typeof setInterval> | undefined;
  let nextRetryAt = 0;
  let inFlight = false;
  let stopped = true;

  function clearTimers(): void {
    if (retryTimer !== undefined) {
      clearTimeoutFn(retryTimer);
      retryTimer = undefined;
    }
    if (countdownTimer !== undefined) {
      clearIntervalFn(countdownTimer);
      countdownTimer = undefined;
    }
  }

  function updateCountdown(): void {
    const remaining = Math.max(0, Math.ceil((nextRetryAt - nowFn()) / 1000));
    retryInSeconds.value = remaining;
  }

  function scheduleNext(): void {
    clearTimers();
    if (stopped) return;
    const delayMs = reconnectBackoffMs(attempt.value);
    nextRetryAt = nowFn() + delayMs;
    updateCountdown();
    countdownTimer = setIntervalFn(updateCountdown, 1000);
    retryTimer = setTimeoutFn(() => {
      void runProbe();
    }, delayMs);
  }

  async function runProbe(): Promise<boolean> {
    if (inFlight) return false;
    clearTimers();
    inFlight = true;
    retrying.value = true;
    retryInSeconds.value = 0;
    try {
      const ok = await options.probe();
      if (stopped) return ok;
      if (ok) {
        stop();
        await options.onRecovered();
        return true;
      }
      attempt.value += 1;
      scheduleNext();
      return false;
    } catch {
      if (stopped) return false;
      attempt.value += 1;
      scheduleNext();
      return false;
    } finally {
      inFlight = false;
      retrying.value = false;
    }
  }

  function start(): void {
    if (!stopped) return;
    stopped = false;
    active.value = true;
    attempt.value = 0;
    scheduleNext();
  }

  async function retryNow(): Promise<boolean> {
    if (stopped) {
      stopped = false;
      active.value = true;
    }
    return runProbe();
  }

  function stop(): void {
    stopped = true;
    active.value = false;
    attempt.value = 0;
    retryInSeconds.value = 0;
    retrying.value = false;
    clearTimers();
  }

  return {
    retryInSeconds,
    retrying,
    active,
    attempt,
    start,
    retryNow,
    stop,
  };
}
