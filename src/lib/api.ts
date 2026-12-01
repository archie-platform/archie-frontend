// Single place that knows how to talk to the backend. Every feature folder goes
// through api.* below, and every api.* method goes through send(), so the CSRF
// header, the Content-Type, the request timeout, and the error shape live in
// this one file.
import { streamStateFor, type StreamState } from "./stream-state.ts";
import { streamURL } from "./stream-url.ts";
import { errors } from "../copy/errors/index.ts";

// DEFAULT_TIMEOUT_MS bounds a request so a daemon that accepts the connection
// but never answers cannot leave the UI in a loading state with no way back.
// The retry affordances rely on fetch settling, so bound it.
const DEFAULT_TIMEOUT_MS = 15000;

/** Query values are omitted when empty, so the server sees an absent filter.
 * An array becomes a repeated parameter, as filters like `categories` expect. */
type QueryValue =
  | string
  | number
  | boolean
  | readonly (string | number)[]
  | null
  | undefined;
export type QueryParams = Record<string, QueryValue>;

/** Opaque payloads are passed through unchanged; the server owns their shape. */
export type Payload = Record<string, unknown>;

// qs builds a query string, omitting empty values so the server sees an
// absent filter rather than an empty one.
function qs(params?: QueryParams): string {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(params || {})) {
    if (v === "" || v == null) continue;
    if (Array.isArray(v)) {
      for (const item of v) {
        if (item !== "" && item != null) q.append(k, String(item));
      }
    } else {
      q.set(k, String(v));
    }
  }
  const s = q.toString();
  return s ? `?${s}` : "";
}

// errorMessage prefers what the server actually said. The server answers these
// with http.Error, i.e. a plain-text reason -- "task is not awaiting
// approval", "max retries reached (3/3)", "Content-Type must be
// application/json" -- and discarding it in favour of "409 Conflict" throws
// away the only part an operator can act on. Only a text/plain body is read:
// a proxy's HTML error page must not pass through as the reason.
async function errorMessage(res: Response): Promise<string> {
  const type = res.headers.get("Content-Type") ?? "";
  // The single binary answers with an RFC 9457 problem whose detail is the
  // reason.
  if (type.includes("application/problem+json")) {
    try {
      const detail = ((await res.json()) as { detail?: unknown }).detail;
      if (typeof detail === "string" && detail) return detail.slice(0, 200);
    } catch {
      // Unreadable problem; fall through to the status.
    }
    return `${res.status} ${res.statusText}`;
  }
  if (type.includes("text/plain")) {
    try {
      const body = (await res.text()).trim();
      if (body) return body.split("\n")[0].slice(0, 200);
    } catch {
      // Body already consumed or unreadable; fall through to the status.
    }
  }
  return `${res.status} ${res.statusText}`;
}

let authenticationStateHandler: ((required: boolean) => void) | undefined;

/** Let the app shell own authentication state without coupling requests to UI. */
export function setAuthenticationStateHandler(
  handler: (required: boolean) => void,
): void {
  authenticationStateHandler = handler;
}

export class ApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

/** How a failed operator action should render. */
export type ActionErrorKind = "session-expired" | "refused" | "broken";

// classifyActionError turns a failed operator action into a rendering
// decision. The server's own handlers already return distinguishable status
// codes for a refused mutation (400/403/409/415 -- bad input, missing CSRF,
// cross-origin, conflicting state, a body that is not JSON) versus a broken
// one (5xx, or no status at all when fetch itself failed -- network drop,
// timeout); 401 additionally means the session -- the server's own token cookie,
// or an upstream forward-auth proxy sitting in front of it -- has expired
// rather than that the action was rejected or the daemon is unwell.
export function classifyActionError(err: unknown): {
  kind: ActionErrorKind;
  message: string;
} {
  const status = err instanceof ApiError ? err.status : undefined;
  const message = describeError(err, errors.common.actionFailed);
  if (status === 401) return { kind: "session-expired", message };
  if (status !== undefined && status >= 400 && status < 500)
    return { kind: "refused", message };
  return { kind: "broken", message };
}

// describeError is the only place a caught error becomes text. The server's
// own reason wins because it is what the operator can act on; anything without
// a message falls back to the caller's catalogue entry, never to String(err).
export function describeError(err: unknown, fallback: string): string {
  if (err instanceof ApiError && err.status === 401)
    return errors.common.sessionExpired;
  if (err instanceof Error && err.message) return err.message;
  return fallback;
}

// send is the only fetch() in the dashboard. It converts a non-ok response
// into an ApiError carrying the server's own explanation and a usable status,
// and hands the raw Response back so the streaming caller can read the body
// itself.
async function send(path: string, init: RequestInit): Promise<Response> {
  let res: Response;
  try {
    res = await fetch(path, init);
  } catch (cause) {
    // A caller's own abort (stopping a chat turn) is not a failure to report.
    if (cause instanceof Error && cause.name === "AbortError") throw cause;
    throw new ApiError(errors.common.network, 0);
  }
  authenticationStateHandler?.(res.status === 401);
  if (!res.ok) throw new ApiError(await errorMessage(res), res.status);
  return res;
}

interface RequestOptions {
  method?: string;
  body?: unknown;
  timeoutMs?: number;
  parse?: boolean;
}

// request performs a JSON request. Every mutating method must declare a JSON
// body: the backend's handlers run authorizeTaskMutation first, and it answers 415
// unless Content-Type is application/json -- including for a mutation that has
// no body to send, because that requirement is what makes a simple cross-origin
// form post inexpressible. Sending the header on every mutation, rather than
// only where a payload happens to exist, is what keeps a bodyless DELETE or
// approve from being refused.
async function request<T = unknown>(
  path: string,
  opts: RequestOptions = {},
): Promise<T> {
  const {
    method = "GET",
    body,
    timeoutMs = DEFAULT_TIMEOUT_MS,
    parse = true,
  } = opts;
  const headers: Record<string, string> = { Accept: "application/json" };
  const init: RequestInit = {
    method,
    headers,
    signal: AbortSignal.timeout(timeoutMs),
  };
  if (method !== "GET") {
    headers["Content-Type"] = "application/json";
    headers["X-Archie-CSRF"] = "1";
  }
  if (body !== undefined) init.body = JSON.stringify(body);

  const res = await send(path, init);
  return (parse ? await res.json() : undefined) as T;
}

export const api = {
  // The archie binary's module API; the wire types are below the object.
  runs: (limit = 50, workflowId?: string, sysQuery?: string) =>
    request<Run[]>("/api/runs" + qs({ limit, workflow_id: workflowId, sys_query: sysQuery })),
  run: (id: string) => request<RunTrail>(`/api/runs/${encodeURIComponent(id)}`),
  /** Queues a parked run again from the step that parked it, or from `from`. */
  retryRun: (id: string, from?: string) =>
    request<Run>(`/api/runs/${encodeURIComponent(id)}/retry`, { method: "POST", body: from ? { from } : {} }),
  /** Asks a run that has not ended to stop, along with the runs it called. */
  cancelRun: (id: string) => request<Run>(`/api/runs/${encodeURIComponent(id)}/cancel`, { method: "POST", body: {} }),
  proposals: (state?: ProposalState, sysQuery?: string) =>
    request<Proposal[]>("/api/proposals" + qs({ state, sys_query: sysQuery })),
  proposal: (id: string) => request<Proposal>(`/api/proposals/${encodeURIComponent(id)}`),
  /** Approves a proposal and the actions it lists; the server applies it. */
  approveProposal: (id: string, assertion?: ApprovalAssertion) =>
    request<Proposal>(`/api/proposals/${encodeURIComponent(id)}/approve`, { method: "POST", body: { assertion } }),
  rejectProposal: (id: string, reason: string) =>
    request<Proposal>(`/api/proposals/${encodeURIComponent(id)}/reject`, { method: "POST", body: { reason } }),
  /** Starts the passkey confirmation that approving an irreversible action needs. */
  beginProposalConfirmation: (id: string) =>
    request<ApprovalConfirmation>(`/api/proposals/${encodeURIComponent(id)}/confirmation`, { method: "POST", body: {} }),
  /** Replays a stored event, the newest by default, against a trigger proposal. */
  dryRunProposal: (id: string, eventId?: string) =>
    request<Proposal>(`/api/proposals/${encodeURIComponent(id)}/dry-run`, { method: "POST", body: eventId ? { event_id: eventId } : {} }),
  /** Proposes a trigger and workflow for a group of unmatched events. */
  proposeForGroup: (groupId: string) =>
    request<Proposal>(`/api/groups/${encodeURIComponent(groupId)}/proposal`, { method: "POST", body: {} }),
  approvals: () => request<Approval[]>("/api/approvals"),
  answerApproval: (id: string, approved: boolean, assertion?: ApprovalAssertion) =>
    request<Approval>(`/api/approvals/${encodeURIComponent(id)}/answer`, { method: "POST", body: { approved, assertion } }),
  /** Starts the passkey confirmation that approving an irreversible action needs. */
  beginApprovalConfirmation: (id: string) =>
    request<ApprovalConfirmation>(`/api/approvals/${encodeURIComponent(id)}/confirmation`, { method: "POST", body: {} }),
  events: (params: { limit?: number; source_id?: string; declared_event_type?: string; matched?: string } = {}) =>
    request<EventRecord[]>("/api/events" + qs(params)),
  event: (id: string) => request<EventDetail>(`/api/events/${encodeURIComponent(id)}`),
  eventGroups: () => request<EventGroup[]>("/api/groups"),
  eventSources: () => request<EventSource_[]>("/api/sources"),
  createEventSource: (input: { label: string; scope?: SourceScope; connector: string } & Partial<SourceVerification>) =>
    request<SourceIssued>("/api/sources", { method: "POST", body: input }),
  updateEventSource: (id: string, connector: string, verification?: SourceVerification) =>
    request<SourceIssued>(`/api/sources/${encodeURIComponent(id)}`, { method: "PUT", body: { connector, ...verification } }),
  sourceCapture: (id: string, capture: boolean) =>
    request<EventSource_>(`/api/sources/${encodeURIComponent(id)}/capture`, { method: "PUT", body: { capture } }),
  /** The runs a trigger started, newest first. */
  triggerDispatches: (id: string) =>
    request<TriggerRun[]>(`/api/triggers/${encodeURIComponent(id)}/dispatches`),
  approveTrigger: (id: string) =>
    request<Trigger>(`/api/triggers/${encodeURIComponent(id)}/approve`, { method: "POST" }),
  pauseTrigger: (id: string) =>
    request<Trigger>(`/api/triggers/${encodeURIComponent(id)}/pause`, { method: "POST" }),
  /** A resumed trigger waits for approval again. */
  resumeTrigger: (id: string) =>
    request<Trigger>(`/api/triggers/${encodeURIComponent(id)}/resume`, { method: "POST" }),
  deleteTrigger: (id: string) =>
    request<void>(`/api/triggers/${encodeURIComponent(id)}`, { method: "DELETE", parse: false }),
  /** The runs a stored delivery started. */
  captureDispatches: (id: string) =>
    request<TriggerRun[]>(`/api/captures/${encodeURIComponent(id)}/dispatches`),
  putSourceKeyFields: (id: string, paths: string[]) =>
    request<{ key_fields: string[] }>(`/api/sources/${encodeURIComponent(id)}/key-fields`, { method: "PUT", body: { paths } }),
  triggers: () => request<Trigger[]>("/api/triggers"),
  createTrigger: (trigger: TriggerInput) => request<Trigger>("/api/triggers", { method: "POST", body: trigger }),
  putTrigger: (id: string, trigger: TriggerInput) =>
    request<Trigger>(`/api/triggers/${encodeURIComponent(id)}`, { method: "PUT", body: trigger }),
  workflowList: (sysQuery?: string) => request<WorkflowVersion[]>("/api/workflows" + qs({ sys_query: sysQuery })),
  /** Creates a workflow, publishing body as its first version when given. */
  createWorkflow: (name: string, body?: string) =>
    request<WorkflowIdentity>("/api/workflows", { method: "POST", body: body === undefined ? { name } : { name, body } }),
  renameWorkflow: (id: string, name: string) =>
    request<WorkflowIdentity>(`/api/workflows/${encodeURIComponent(id)}/name`, { method: "PUT", body: { name } }),
  workflow: (id: string, version?: number) =>
    request<WorkflowVersion>(`/api/workflows/${encodeURIComponent(id)}` + qs({ version })),
  putWorkflow: (id: string, body: string, expectedVersion?: number) =>
    request<WorkflowVersion>(`/api/workflows/${encodeURIComponent(id)}`, { method: "PUT", body: { body, expected_version: expectedVersion } }),
  deleteWorkflow: (id: string) => request<void>(`/api/workflows/${encodeURIComponent(id)}`, { method: "DELETE", parse: false }),
  setWorkflowEnabled: (id: string, enabled: boolean) =>
    request<WorkflowVersion>(`/api/workflows/${encodeURIComponent(id)}/enabled`, { method: "PUT", body: { enabled } }),
  runWorkflow: (id: string, input?: Record<string, unknown>) =>
    request<Run>(`/api/workflows/${encodeURIComponent(id)}/runs`, { method: "POST", body: { input } }),
  workflowDrafts: () => request<WorkflowDraft[]>("/api/workflow-drafts"),
  /** A workflow's draft, or null when it has none. */
  workflowDraft: async (id: string) => {
    try {
      return await request<WorkflowDraft>(`/api/workflows/${encodeURIComponent(id)}/draft`);
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 404) return null;
      throw cause;
    }
  },
  /** Saves a draft; `revision` is the one last read, 0 for none, and a stale one fails with 409. */
  putWorkflowDraft: (id: string, body: string, revision: number) =>
    request<WorkflowDraft>(`/api/workflows/${encodeURIComponent(id)}/draft`, { method: "PUT", body: { body, revision } }),
  discardWorkflowDraft: (id: string) => request<void>(`/api/workflows/${encodeURIComponent(id)}/draft`, { method: "DELETE", parse: false }),
  testWorkflowDraft: (id: string, input?: Record<string, unknown>) =>
    request<Run>(`/api/workflows/${encodeURIComponent(id)}/draft/test-run`, { method: "POST", body: { input } }),
  workflowStats: () => request<WorkflowStats[]>("/api/workflow-stats"),
  workflowStepTypes: () => request<StepType[]>("/api/workflow-step-types"),
  extensionKinds: () => request<ExtensionKindInfo[]>("/api/extension-kinds"),
  extensions: (kind: ExtensionKind) => request<Extension[]>(`/api/${kind}`),
  allExtensions: () => request<Extension[]>("/api/extensions"),
  packages: () => request<PackageView[]>("/api/packages"),
  createInstallation: (body: InstallationInput) =>
    request<Extension>("/api/installations", { method: "POST", body, timeoutMs: 120_000 }),
  updateInstallation: (id: string, body: InstallationUpdate) =>
    request<Extension>(`/api/installations/${id}`, { method: "PUT", body, timeoutMs: 120_000 }),
  removeInstallation: (id: string) =>
    request<{ name: string; state: string }>(`/api/installations/${id}`, { method: "DELETE" }),
  putInstallationOverride: (id: string, scope: "org" | "person", off: boolean) =>
    request<{ name: string; state: string }>(`/api/installations/${id}/override`, { method: "PUT", body: { scope, off } }),
  removePackage: (name: string) =>
    request<{ name: string; state: string }>(`/api/packages/${encodeURIComponent(name)}`, { method: "DELETE" }),
  registerPackageVersion: (name: string, version?: string) =>
    request<PackageVersion>(`/api/packages/${encodeURIComponent(name)}/versions`, { method: "POST", body: { version }, timeoutMs: 120_000 }),
  acceptPackageVersion: (name: string, version: string, body?: GrantsInput) =>
    request<PackageVersion>(`/api/packages/${encodeURIComponent(name)}/versions/${encodeURIComponent(version)}/accept`, { method: "POST", body: body ?? {}, timeoutMs: 120_000 }),
  setPackageDefaultVersion: (name: string, version: string) =>
    request<PackageVersion>(`/api/packages/${encodeURIComponent(name)}/default-version`, { method: "PUT", body: { version }, timeoutMs: 120_000 }),
  setPackageUpdatePolicy: (name: string, policy: "manual" | "auto") =>
    request<{ name: string; state: string }>(`/api/packages/${encodeURIComponent(name)}/update-policy`, { method: "PUT", body: { policy } }),
  removePackageVersion: (name: string, version: string) =>
    request<{ name: string; state: string }>(`/api/packages/${encodeURIComponent(name)}/versions/${encodeURIComponent(version)}`, { method: "DELETE" }),
  catalogue: () => request<CatalogueEntry[]>("/api/extensions/catalogue"),
  installCatalogue: (name: string, body: CatalogueInstallInput) =>
    request<Extension>(`/api/extensions/catalogue/${encodeURIComponent(name)}/install`, { method: "POST", body, timeoutMs: 120_000 }),
  catalogueSource: () => request<CatalogueSourceView>("/api/extensions/catalogue-source"),
  putCatalogueSource: (source: CatalogueSourceInput) =>
    request<CatalogueSourceView>("/api/extensions/catalogue-source", { method: "PUT", body: source }),
  resetCatalogueSource: () =>
    request<CatalogueSourceView>("/api/extensions/catalogue-source", { method: "DELETE" }),
  acceptExtension: (kind: ExtensionKind, name: string, body: ExtensionInput) =>
    request<{ name: string; state: string }>(`/api/${kind}/${encodeURIComponent(name)}`, { method: "PUT", body, timeoutMs: 60_000 }),
  removeExtension: (kind: ExtensionKind, name: string) =>
    request<{ name: string; state: string }>(`/api/${kind}/${encodeURIComponent(name)}`, { method: "DELETE" }),
  credentials: () => request<Credential[]>("/api/credentials"),
  credentialKinds: () => request<CredentialKind[]>("/api/credential-kinds"),
  putCredential: (name: string, kind: string, fields: Record<string, CredentialField>, scope: ExtensionScope = "instance") =>
    request<{ name: string; kind: string; scope: ExtensionScope; restarted: string[] }>(`/api/credentials/${encodeURIComponent(name)}`, { method: "PUT", body: { kind, fields, scope }, timeoutMs: 60_000 }),
  orgSettings: () => request<OrgSettings>("/api/settings"),
  putOrgSettings: (settings: OrgSettings) =>
    request<OrgSettings>("/api/settings", { method: "PUT", body: settings }),
  instructions: () => request<{ text: string }>("/api/settings/instructions"),
  saveInstructions: (text: string) =>
    request<{ text: string }>("/api/settings/instructions", { method: "PUT", body: { text } }),
  modelProviders: () => request<ModelProvider[]>("/api/settings/model-providers"),
  createModelProvider: (provider: ModelProviderInput) =>
    request<ModelProvider>("/api/settings/model-providers", { method: "POST", body: provider }),
  putModelProvider: (id: string, provider: ModelProviderInput) =>
    request<ModelProvider>(`/api/settings/model-providers/${encodeURIComponent(id)}`, { method: "PUT", body: provider }),
  deleteModelProvider: (id: string) =>
    request<void>(`/api/settings/model-providers/${encodeURIComponent(id)}`, { method: "DELETE", parse: false }),
  modelProviderModels: (id: string) =>
    request<ProviderModels>(`/api/settings/model-providers/${encodeURIComponent(id)}/models`),
  modelClasses: () => request<ModelClass[]>("/api/settings/model-classes"),
  modelPolicy: () => request<ModelPolicy>("/api/settings/model-policy"),
  putModelPolicy: (policy: ModelPolicy) =>
    request<ModelPolicy>("/api/settings/model-policy", { method: "PUT", body: policy }),
  agentModels: () => request<Record<string, AgentModel>>("/api/settings/agent-models"),
  putAgentModel: (alias: string, model: AgentModel) =>
    request<AgentModel>("/api/settings/agent-model" + qs({ alias }), { method: "PUT", body: model }),
  deleteAgentModel: (alias: string) =>
    request<void>("/api/settings/agent-model" + qs({ alias }), { method: "DELETE", parse: false }),
  testAgentModel: (model: AgentModel) =>
    request<{ answer: string; model: string }>("/api/settings/agent-model/test", { method: "POST", body: model, timeoutMs: 60_000 }),
  policyText: (kind: PolicyKind, version?: number) =>
    request<PolicyText>(`/api/policies/${kind}` + qs({ version })),
  putPolicyText: (kind: PolicyKind, body: string) =>
    request<PolicyText>(`/api/policies/${kind}`, { method: "PUT", body: { body } }),
  guards: (sysQuery?: string) => request<List<Guard>>("/api/controls/guards" + qs({ sys_query: sysQuery })),
  actionTypes: (sysQuery?: string) => request<ActionType[]>("/api/action-types" + qs({ sys_query: sysQuery })),
  actionType: (id: string) => request<ActionTypeDetail>(`/api/action-types/${encodeURIComponent(id)}`),
  resetActionType: (id: string) =>
    request<ActionType>(`/api/action-types/${encodeURIComponent(id)}/reset`, { method: "POST" }),
 recoveryCode: () => request<{code:string}>("/api/account/recovery",{method:"POST",body:{}}),
 recoverAccount: (email:string,code:string,password:string) => request<void>("/api/auth/recover",{method:"POST",body:{email,code,password},parse:false}),
 authStatus: <T = unknown>() => request<T>("/api/auth/status"),
 setupAccount: (body: unknown) => request("/api/auth/setup", {method:"POST",body}),
 signIn: (email: string,password: string) => request("/api/auth/login",{method:"POST",body:{email,password}}),
 signOut: () => request<void>("/api/auth/logout",{method:"POST",body:{},parse:false}),
 createAccount: (body: unknown) => request("/api/accounts",{method:"POST",body}),
 changePassword: (current_password: string,new_password: string) => request<void>("/api/account/password",{method:"POST",body:{current_password,new_password},parse:false}),
 authentication: <T = unknown>() => request<T>("/api/authentication"),
 saveAuthentication: (body: unknown) => request<void>("/api/authentication",{method:"PUT",body,parse:false}),
 tokens: <T = unknown>() => request<T>("/api/tokens"),
 createToken: (name:string,days:number) => request<{token:string}>("/api/tokens",{method:"POST",body:{name,days}}),
 revokeToken: (id:string) => request<void>(`/api/tokens/${encodeURIComponent(id)}`,{method:"DELETE",body:{},parse:false}),
 passkeys: () => request<{passkeys:{id:string;name:string}[]}>("/api/account/passkeys"),
 deletePasskey: (id:string) => request<void>(`/api/account/passkeys/${encodeURIComponent(id)}`,{method:"DELETE",body:{},parse:false}),
 beginPasskey: <T = unknown>(registration:boolean) => request<T>(registration?"/api/account/passkeys/begin":"/api/auth/passkey/begin",{method:"POST",body:{}}),
 finishPasskey: (registration:boolean,credential:unknown,name:string) => request(registration?"/api/account/passkeys/finish":"/api/auth/passkey/finish",{method:"POST",body:{credential,name}}),
  notes: () => request<MemoryNotes>("/api/memory/notes"),
  rememberNote: (text: string) => request<MemoryNote>("/api/memory/notes", { method: "POST", body: { text } }),
  correctNote: (id: string, text: string) =>
    request<MemoryNote>(`/api/memory/notes/${encodeURIComponent(id)}`, { method: "PATCH", body: { text } }),
  setNoteDisabled: (id: string, disabled: boolean) =>
    request<void>(`/api/memory/notes/${encodeURIComponent(id)}/disabled`, { method: "POST", body: { disabled }, parse: false }),
  forgetNote: (id: string) =>
    request<void>(`/api/memory/notes/${encodeURIComponent(id)}`, { method: "DELETE", body: {}, parse: false }),
  sharedNotes: () => request<MemoryNotes>("/api/memory/shared"),
  publishNote: (text: string) => request<MemoryNote>("/api/memory/shared", { method: "POST", body: { text } }),
  revokeSharedNote: (id: string) =>
    request<void>(`/api/memory/shared/${encodeURIComponent(id)}`, { method: "DELETE", body: {}, parse: false }),
  noteVersions: (id: string) =>
    request<MemoryVersions>(`/api/memory/shared/${encodeURIComponent(id)}/versions`),
  rollbackNote: (id: string, version: number) =>
    request<MemoryNote>(`/api/memory/shared/${encodeURIComponent(id)}/rollback`, { method: "POST", body: { version } }),
  noteProposals: () => request<MemoryNotes>("/api/memory/proposals"),
  publishProposal: (id: string) =>
    request<MemoryNote>(`/api/memory/proposals/${encodeURIComponent(id)}/publish`, { method: "POST", body: {} }),
  health: <T = unknown>() => request<T>("/health/detailed"),
  systemHealth: () => request<SystemHealth>("/api/system/health"),
  bootstrap: () => request<Bootstrap>("/api/system/bootstrap"),
  policies: <T = unknown>() => request<T>("/api/access/policies"),
  decisions: <T = unknown>(params: QueryParams = {}) =>
    request<T>("/api/access/decisions" + qs(params)),
  putPolicy: (policy: unknown) =>
    request<{ version: number }>("/api/access/policies", { method: "PUT", body: policy }),
  deletePolicy: (policy: unknown) =>
    request<void>("/api/access/policies", { method: "DELETE", body: policy, parse: false }),
  orgs: <T = unknown>() => request<T>("/api/orgs"),
  org: <T = unknown>(id: string) => request<T>(`/api/orgs/${encodeURIComponent(id)}`),
  // renameOrg changes the org's display name; expected_version refuses a save
  // made from a name someone else has since changed.
  renameOrg: <T = unknown>(id: string, change: { name: string; expected_version: number }) =>
    request<T>(`/api/orgs/${encodeURIComponent(id)}`, { method: "PATCH", body: change }),
  orgWorkspaces: <T = unknown>(id: string) =>
    request<T>(`/api/orgs/${encodeURIComponent(id)}/workspaces`),
  createOrgWorkspace: <T = unknown>(
    id: string,
    workspace: { id: string; name: string; environment?: string },
  ) =>
    request<T>(`/api/orgs/${encodeURIComponent(id)}/workspaces`, {
      method: "POST",
      body: workspace,
    }),
  renameOrgWorkspace: <T = unknown>(
    id: string,
    workspace: string,
    change: { name: string; expected_version: number },
  ) =>
    request<T>(
      `/api/orgs/${encodeURIComponent(id)}/workspaces/${encodeURIComponent(workspace)}`,
      { method: "PATCH", body: change },
    ),
  // orgHistory lists the org's appended name changes, newest first.
  orgHistory: <T = unknown>(id: string) =>
    request<T>(`/api/orgs/${encodeURIComponent(id)}/history`),
  orgMembers: <T = unknown>(id: string) =>
    request<T>(`/api/orgs/${encodeURIComponent(id)}/members`),
  orgMemberCandidates: <T = unknown>(id: string) =>
    request<T>(`/api/orgs/${encodeURIComponent(id)}/member-candidates`),
  addOrgMember: <T = unknown>(
    id: string,
    member: { subject?: string; email?: string; role: string },
  ) =>
    request<T>(`/api/orgs/${encodeURIComponent(id)}/members`, {
      method: "POST",
      body: member,
    }),
  setOrgMember: <T = unknown>(
    id: string,
    identity: string,
    member: { role: string; workspace?: string },
  ) =>
    request<T>(
      `/api/orgs/${encodeURIComponent(id)}/members/${encodeURIComponent(identity)}`,
      { method: "PUT", body: member },
    ),
  removeOrgMember: (id: string, identity: string, workspace?: string) =>
    request<void>(
      `/api/orgs/${encodeURIComponent(id)}/members/${encodeURIComponent(identity)}` +
        qs({ workspace }),
      { method: "DELETE", parse: false },
    ),
  /** Suspending stops a member acting at once; their memberships stay. */
  suspendOrgMember: (id: string, identity: string) =>
    request<void>(
      `/api/orgs/${encodeURIComponent(id)}/members/${encodeURIComponent(identity)}/suspend`,
      { method: "POST", parse: false },
    ),
  reactivateOrgMember: (id: string, identity: string) =>
    request<void>(
      `/api/orgs/${encodeURIComponent(id)}/members/${encodeURIComponent(identity)}/reactivate`,
      { method: "POST", parse: false },
    ),
  channelLinks: () => request<ChannelLinks>("/api/account/channels"),
  /** Issues a single-use code and returns the URL that sends it to the channel. */
  beginChannelLink: (connector: string) =>
    request<ChannelLinkStart>(`/api/account/channels/${encodeURIComponent(connector)}/link`, { method: "POST" }),
  unlinkChannel: (connector: string, subject: string) =>
    request<void>(`/api/account/channels/${encodeURIComponent(connector)}/${encodeURIComponent(subject)}`, {
      method: "DELETE",
      parse: false,
    }),
  workflows: <T = unknown>() => request<T>("/api/workflows"),
  capabilities: <T = unknown>() => request<T>("/api/capabilities"),
  captures: <T = unknown>(limit?: number) =>
    request<T>("/api/captures" + qs({ limit })),
  eventTypes: <T = unknown>() => request<T>("/api/event-types"),
  eventTypeCreate: <T = unknown>(eventType: Payload) =>
    request<T>("/api/event-types", { method: "POST", body: eventType }),
  eventTypeUpdate: <T = unknown>(id: string, eventType: Payload) =>
    request<T>(`/api/event-types/${encodeURIComponent(id)}`, {
      method: "PUT",
      body: eventType,
    }),
  eventTypeDelete: (id: string) =>
    request<void>(`/api/event-types/${encodeURIComponent(id)}`, {
      method: "DELETE",
      parse: false,
    }),
  mappings: <T = unknown>() => request<T>("/api/mappings"),
  mappingCreate: <T = unknown>(mapping: Payload) =>
    request<T>("/api/mappings", { method: "POST", body: mapping }),
  mappingUpdate: <T = unknown>(id: string, mapping: Payload) =>
    request<T>(`/api/mappings/${encodeURIComponent(id)}`, {
      method: "PATCH",
      body: mapping,
    }),
  // A delete answers 204, so there is no body to parse.
  mappingDelete: (id: string) =>
    request<void>(`/api/mappings/${encodeURIComponent(id)}`, {
      method: "DELETE",
      parse: false,
    }),
  mappingPreview: <T = unknown>(captureId: string, fields: unknown) =>
    request<T>("/api/mappings/preview", {
      method: "POST",
      body: { capture_id: captureId, fields },
    }),
  sourceSigning: (id: string, signed: boolean) =>
    request<EventSource_>(`/api/sources/${encodeURIComponent(id)}/signing`, {
      method: "POST",
      body: { signed },
    }),
  sourceApproveUnsigned: (id: string) =>
    request<EventSource_>(`/api/sources/${encodeURIComponent(id)}/approve-unsigned`, {
      method: "POST",
    }),
  sourceLabel: (id: string, label: string) =>
    request<EventSource_>(`/api/sources/${encodeURIComponent(id)}/label`, { method: "PUT", body: { label } }),
  sourceDeliveryHeader: (id: string, header: string) =>
    request<EventSource_>(`/api/sources/${encodeURIComponent(id)}/delivery-header`, { method: "PUT", body: { header } }),
  sourceDelete: (id: string) =>
    request<void>(`/api/sources/${encodeURIComponent(id)}`, { method: "DELETE", parse: false }),
  sourceSecret: (id: string) =>
    request<EventSource_>(`/api/sources/${encodeURIComponent(id)}/secret`, {
      method: "POST",
    }),
  chatSessions: () => request<ChatSessions>("/api/chat/sessions"),
  chatCreateSession: () => request<ChatSessionView>("/api/chat/sessions", { method: "POST" }),
  chatRenameSession: (id: string, title: string) =>
    request<ChatSessionView>(`/api/chat/sessions/${encodeURIComponent(id)}`, { method: "PATCH", body: { title } }),
  chatDeleteSession: (id: string) =>
    request<void>(`/api/chat/sessions/${encodeURIComponent(id)}`, { method: "DELETE", parse: false }),
  chatTurns: (id: string) => request<ChatTurnRecord[]>(`/api/chat/sessions/${encodeURIComponent(id)}/turns`),
  chatSend: (id: string, body: { text: string; page?: string; page_label?: string }) =>
    request<ChatTurnRecord>(`/api/chat/sessions/${encodeURIComponent(id)}/turns`, { method: "POST", body }),
  chatCancelTurn: (id: string) =>
    request<ChatTurnRecord>(`/api/chat/turns/${encodeURIComponent(id)}/cancel`, { method: "POST" }),
  // A server-sent event stream cannot be parsed as JSON and outlives a normal
  // request, so the caller owns the abort controller and the timeout, and
  // reads the body itself. `after` is the last event seq already read.
  chatTurnEvents: (id: string, after: number, opts: { signal?: AbortSignal } = {}) =>
    send(`/api/chat/turns/${encodeURIComponent(id)}/events${after ? qs({ after }) : ""}`, {
      headers: { Accept: "text/event-stream" },
      signal: opts.signal,
    }),
  auditEvents: (params: QueryParams = {}) =>
    request<AuditEventsResponse>("/api/audit/events" + qs(params)),
  auditExportUrl: (params: QueryParams = {}) =>
    "/api/audit/events/export" + qs(params),
  exportBundle: () => request<BundleExportReply>("/api/bundles/export"),
  diffBundle: (body: { bundle_yaml: string }) =>
    request<BundleDiffReply>("/api/bundles/diff", { method: "POST", body }),
  applyBundle: (body: {
    bundle_yaml: string;
    bindings_yaml?: string;
    dry_run?: boolean;
    expect_digest?: string;
  }) => request<BundleApplyReply>("/api/bundles/apply", { method: "POST", body }),
};

/** One note, in one memory class. A note is readable only in its scope: a
 * person's own notes, or the ones an administrator published to the org. */
export interface MemoryNote {
  id: string;
  class: string;
  scope: "person" | "shared";
  state: "pending" | "published";
  purpose: string;
  text: string;
  owner_id?: string;
  shared_by?: string;
  version: number;
  disabled: boolean;
  created_at: string;
}

/** The notes a memory read returns. */
export interface MemoryNotes {
  notes: MemoryNote[];
}

/** One published version of a shared note, which can be published again. */
export interface MemoryNoteVersion {
  version: number;
  text: string;
  purpose: string;
  publisher_id: string;
  published_at: string;
}

export interface MemoryVersions {
  versions: MemoryNoteVersion[];
}

/** GET /api/chat/sessions: the conversations and the model that answers. */
export interface ChatSessions {
  sessions: ChatSessionView[];
  active_model?: string;
  model_error?: string;
}

export interface ChatSessionView {
  session_id: string;
  title: string;
  created_at: string;
  updated_at: string;
}

/** One turn of a conversation, with what it did, as the chat API records it. */
export interface ChatTurnRecord {
  id: string;
  session_id: string;
  seq: number;
  state: "queued" | "running" | "succeeded" | "failed" | "cancelled";
  text: string;
  page?: string;
  page_label?: string;
  reply: string;
  reasoning?: string;
  error?: string;
  tool_calls: { id: string; name: string; parameters: string; text: string; failed?: boolean; duration_ms: number; text_offset: number }[];
  approvals: ChatApprovalRecord[];
  actions: ChatActionRecord[];
  navigate: { path: string; label: string }[];
  created_at: string;
  finished_at?: string;
}

/** An action judgement held in a chat turn and put to people. */
export interface ChatApprovalRecord {
  request_id: string;
  action: string;
  summary: string;
  level: string;
  deadline: string;
}

/** What became of a held action once its approval was answered. */
export interface ChatActionRecord {
  request_id: string;
  state: string;
  result?: string;
}

export interface Run {
  id: string;
  /** Empty for a test run of a document that isn't a workflow yet. */
  workflow_id?: string;
  /** The workflow's current name. */
  workflow: string;
  workflow_version: number;
  state: string;
  attempts: number;
  error?: string;
  /** What the run's ending says: a finish step's detail, or why a step parked it. */
  detail?: string;
  created_at: string;
  finished_at?: string;
  result?: unknown;
  /** A test run of a draft, which changes nothing. */
  dry?: boolean;
}

/** A channel account linked to the signed-in account. */
export interface ChannelLink {
  connector: string;
  subject: string;
  name: string;
  linked_at: string;
}

/** The connectors that can link, and the channel accounts already linked. */
export interface ChannelLinks {
  connectors: string[];
  linked: ChannelLink[];
}

/** A link code ready to open in a channel. */
export interface ChannelLinkStart {
  url: string;
  expires_at: string;
}

/** A passkey assertion made for one approval request. */
export interface ApprovalAssertion {
  token: string;
  credential: unknown;
}

/** One module's or dependency's readiness. */
export interface HealthCheck {
  name: string;
  healthy: boolean;
  error?: string;
}

/** One accepted package: a connector, secret engine, guard or MCP server. */
export interface ConnectorHealth {
  name: string;
  contract: string;
  healthy: boolean;
  error?: string;
  failed_at?: string;
}

export interface RunCounts {
  queued: number;
  running: number;
  waiting: number;
  waiting_approval: number;
  parked: number;
}

/** What the binary reports about itself: GET /api/system/health. */
export interface SystemHealth {
  version: string;
  healthy: boolean;
  checked_at: string;
  checks: HealthCheck[];
  connectors: ConnectorHealth[];
  runner: { healthy: boolean; workers: number; error?: string; error_at?: string };
  waiting?: { approvals: number; runs: RunCounts };
  last_failure?: { source: string; cause: string; at: string; run_id?: string };
  setup?: { title: string; detail?: string; done: boolean; path?: string }[];
}

/** The values only the config file sets: GET /api/system/bootstrap. */
export interface Bootstrap {
  listen: string;
  database_host: string;
  schemas: number;
  admin_token_set: boolean;
  sealing_identity_set: boolean;
}

export type ProposalState = "pending" | "approved" | "rejected" | "published" | "superseded" | "withdrawn";

export interface ProposalAction {
  seq: number;
  connector: string;
  action: string;
  target_kind: string;
  target_id: string;
  input: unknown;
  decision_id: string;
  /** How far judgement lets the action run, as shown when it was proposed. */
  level?: string;
  reason?: string;
  refused_by?: string;
  verdicts?: { guard: string; ceiling: string; findings?: { text: string }[]; failed?: string }[];
  state: "pending" | "ran" | "failed" | "unknown" | "refused" | "skipped";
  outcome?: string;
  settled_at?: string;
}

export interface ProposalTrigger {
  group_id: string;
  name: string;
  source_id: string;
  declared_event_type: string;
  filter: Record<string, string>;
  workflow: string;
  policy_kind: "hard_rules" | "change_request";
  policy: string;
  dry_run?: { run_id: string; state: string; error?: string; findings?: string; actions: { action: string; target: string; level: string; outcome: string; why?: string }[] };
  dry_event_id?: string;
  installed_version?: number;
}

export interface Proposal {
  id: string;
  kind: "root_cause_fix" | "trigger" | "workflow_change" | "ceiling_raise" | "policy_change";
  state: ProposalState;
  /** Who must approve: the owner, or a person with authority over policies. */
  needs: "owner" | "authority";
  title: string;
  summary: string;
  evidence: unknown;
  change?: unknown;
  trigger?: ProposalTrigger;
  target_kind: string;
  target_id?: string;
  actions: ProposalAction[];
  prompted_by: string[];
  run_id?: string;
  proposed_by_id: string;
  created_at: string;
  answered_by_id?: string;
  answered_at?: string;
  answer_reason?: string;
  published_at?: string;
}

export interface ApprovalConfirmation {
  token: string;
  options: { publicKey: Record<string, unknown> };
}

/** One action an approval request covers, in the order the request covers
 * them: the first action, or the whole sequence one request asks about. */
export interface ApprovalStep {
  decision_id: string;
  /** The connector and action, as "connector action". */
  action: string;
  /** "kind:id". */
  target: string;
  level: string;
}

export interface Approval {
  id: string;
  run_id: string;
  step: number;
  kind: string;
  /** The connector and action of the request's first action. */
  action: string;
  /** The first action's "kind:id" target. */
  target: string;
  level: string;
  summary: string;
  state: string;
  initiator_id?: string;
  require_sod?: boolean;
  /** The actions the request covers, in the order they run. An autonomy
   * proposal covers none. */
  steps?: ApprovalStep[];
  requested_at: string;
  deadline?: string;
  answered_at?: string;
  answered_by?: string;
  answered_by_id?: string;
  answered_via?: string;
}

export interface AuditEvent {
  id: string;
  org_id: string;
  at: string;
  category: string;
  action: string;
  actor_id: string;
  actor_kind?: string;
  resource_kind?: string;
  resource_id?: string;
  outcome: string;
  trace_id?: string;
  detail?: Record<string, unknown>;
}

export interface AuditEventsResponse {
  events: AuditEvent[];
  more: boolean;
}

export interface BundleDiff {
  workflows?: { op: string; name: string; details?: string[] }[];
  access_policies?: { op: string; id: string }[];
  judgement_rules?: { op: string; kind: string }[];
  action_types?: {
    op: string;
    connector: string;
    action: string;
    target_kind: string;
    environment: string;
    details?: string[];
  }[];
}

export interface BundleExportReply {
  schema_version: string;
  exported_at: string;
  digest: string;
  bundle_yaml: string;
}

export interface BundleDiffReply {
  digest: string;
  empty: boolean;
  formatted: string;
  diff: BundleDiff;
}

export interface BundleApplyReply {
  digest: string;
  dry_run: boolean;
  applied: boolean;
  empty: boolean;
  formatted: string;
  diff: BundleDiff;
}

interface Decision {
  id: string;
  level: string;
  reason?: string;
  refused_by?: string;
  dry?: boolean;
  change_request?: boolean;
  change_request_rule?: string;
  at: string;
  action: { connector: string; name: string; target?: { Kind?: string; ID?: string; Environment?: string } };
  verdicts?: { guard: string; advisory: boolean; ceiling?: string; findings?: { text: string; evidence?: string; strength?: string }[]; failed?: string }[];
}

export interface RunAction {
  decision: Decision;
  rejudged?: Decision;
  approval?: Approval;
  effect?: { state: string; output?: string; error?: string; at?: string };
  /** Why an action of a sequence stopped the rest of it. */
  stop?: string;
}

export interface RunEntry {
  seq: number;
  kind: string;
  name?: string;
  at?: string;
  text?: string;
  output?: string;
  error?: string;
  unknown?: boolean;
  /** The top-level step of the definition that made the entry. */
  step?: string;
  tool_calls?: { id?: string; name: string; input: string }[];
  /** What a step recorded, when it is not an agent's own call. */
  value?: unknown;
  reasoning?: string;
  /** The model request exactly as sent: messages, tools and sampling settings. */
  request?: { messages?: { role: string; content?: string }[] };
  usage?: { prompt_tokens?: number; completion_tokens?: number; cached_tokens?: number };
  finish_reason?: string;
  input?: string;
  call_id?: string;
}

/** How far one top-level step of a run's definition got. */
export interface RunStage {
  name: string;
  type: string;
  state: "pending" | "running" | "waiting" | "succeeded" | "failed" | "skipped" | "cancelled";
  started_at?: string;
  ended_at?: string;
  error?: string;
  /** The step's result summary. */
  summary?: string;
  /** The item the step acted on, such as a chat on a messaging channel. */
  target?: { kind: string; id: string };
}

export interface RunTrail {
  run: Run;
  origin?: { event_id?: string; source_id?: string; source?: string; declared_event_type?: string; trigger_id?: string; trigger?: string; received_at?: string };
  actions?: RunAction[];
  entries?: RunEntry[];
  /** The document the run executes: its version, or the draft a test run tested. */
  definition?: string;
  stages: RunStage[];
}

export interface EventRecord {
  id: string;
  /** Empty for a schedule tick. */
  source_id?: string;
  /** The source's label. */
  source?: string;
  declared_event_type: string;
  matched: boolean;
  received_at: string;
  occurred_at?: string;
  dispatched_at?: string;
  linked_to?: string;
  fields?: unknown;
  /** How the delivery was verified; empty for an event a connector streamed. */
  verification?: "signed" | "token" | "unsigned" | "";
}

/** One mapping field that did not resolve against an event's payload. */
export interface MappingFailure {
  field_name: string;
  path: string;
  reason: "missing" | "null" | "type_mismatch";
  /** The value found at the path when it has the wrong type. */
  value?: unknown;
}

/** Why a trigger that matched an event started no run. */
export interface NoRunReason {
  code: "mapping_mismatch" | "access_denied" | "workflow_disabled" | string;
  mapping?: string;
  failures?: MappingFailure[];
  workflow_id?: string;
  /** The workflow's name when the dispatch was refused. */
  workflow?: string;
  detail?: string;
}

/** The outcome of a trigger for a stored event: the run it started, or the reason no run started. */
export interface TriggerRun {
  event_id: string;
  run_id?: string;
  outcome: "started" | "failed" | "denied" | "disabled";
  reason?: NoRunReason;
  trigger_id: string;
  /** The trigger's current name. */
  trigger: string;
  created_at?: string;
}

export interface EventDetail {
  id?: string;
  source_id?: string;
  source?: string;
  declared_event_type?: string;
  matched?: boolean;
  body: unknown;
  runs?: TriggerRun[];
}

export interface EventGroup {
  id: string;
  count: number;
  first_seen: string;
  last_seen: string;
  proposed: { source_id: string; source?: string; declared_event_type: string; filter?: unknown };
}

// Named with a trailing underscore: EventSource is the browser's SSE class.
export interface SourceVerification {
  verification: "token" | "hmac" | "none";
  hmac_header?: string;
  hmac_prefix?: string;
  /** Write-only: sealed on save and never returned. */
  hmac_secret?: string;
}

/** Who owns a source: the organisation, or the one person who can see and use it. */
export type SourceScope = "org" | "person";

/** What creating or updating a source returns; token and secret are shown once. */
export interface SourceIssued {
  id: string;
  token?: string;
  secret?: string;
  url: string;
}

export interface EventSource_ {
  id: string;
  scope: SourceScope;
  /** The name people see, unique within the scope. */
  label: string;
  /** The webhook URL identified by the source UUID. */
  url: string;
  connector: string;
  key_fields?: string[];
  token_set: boolean;
  verification: "token" | "hmac" | "none";
  hmac_header?: string;
  hmac_prefix?: string;
  hmac_secret_set: boolean;
  /** The header a sender repeats on every retry of one delivery. */
  delivery_header?: string;
  signing: "signed" | "token" | "unsigned_pending_approval" | "unsigned";
  /** Whether the source keeps each delivery's headers and payload. */
  capture: boolean;
  /** A signing secret the request issued; shown once. */
  secret?: string;
}

export interface Trigger {
  id: string;
  name: string;
  /** Empty for a scheduled trigger. */
  source_id?: string;
  /** The source's label. */
  source?: string;
  declared_event_type?: string;
  every?: string;
  workflow_id: string;
  /** The workflow's current name. */
  workflow: string;
  filter?: Record<string, string>;
  enabled: boolean;
  status: "pending_approval" | "armed" | "paused";
  event_type_id?: string;
  mapping_id?: string;
  /** The source takes deliveries with no verification. */
  unsigned: boolean;
}

export interface TriggerInput {
  name: string;
  source_id?: string;
  declared_event_type?: string;
  every?: string;
  workflow_id: string;
  filter?: Record<string, string>;
  disabled: boolean;
  event_type_id?: string;
  mapping_id?: string;
  /** Save waiting for approval. */
  pending?: boolean;
}

/** A workflow apart from its versions. */
export interface WorkflowIdentity {
  id: string;
  name: string;
  enabled: boolean;
  /** The version published with it, 0 when none was. */
  version: number;
}

export interface WorkflowVersion {
  id: string;
  name: string;
  version: number;
  body: string;
  steps?: string[];
  created_at: string;
  created_by?: string;
  /** False for a workflow nothing may start. */
  enabled: boolean;
}

/** The unpublished edit of a workflow. */
export interface WorkflowDraft {
  workflow_id: string;
  /** The workflow's name. */
  name: string;
  body: string;
  /** The published version it began from, 0 for a workflow not yet published. */
  base_version: number;
  /** Counts the draft's writes; a save names the one it last read. */
  revision: number;
  updated_by: string;
  updated_at: string;
}

export interface WorkflowStats {
  workflow_id: string;
  /** The workflow's name. */
  workflow: string;
  total: number;
  succeeded: number;
  /** Runs that failed, parked or were declined. */
  failed: number;
  /** Runs that have not ended. */
  active: number;
  /** The share of ended runs that succeeded; absent until one has ended. */
  success_rate?: number;
  last_run: { id: string; state: string; at: string };
}

export interface StepType {
  name: string;
  title: string;
  needs_repository: boolean;
  settings?: unknown;
}

export type ExtensionGroup = "platform" | "integration" | "agent";

/** Who owns an installation or a credential: the instance, an organisation or
 * a person. */
export type ExtensionScope = "instance" | "org" | "person";

/** An accepted-package kind, as the server lists it: the path segment of its API. */
export type ExtensionKind = string;

export interface ExtensionKindInfo {
  kind: ExtensionKind;
  /** The package contract this kind accepts. */
  contract: string;
  label: string;
  singular: string;
  group: ExtensionGroup;
}

export interface SettingField {
  key: string;
  label?: string;
  description?: string;
  type?: string;
  options?: string[];
  required?: boolean;
  secret?: boolean;
  /** A sample value, shown beside the key. */
  example?: string;
}

/** One event type, action, delivery or lookup a connector declared. */
export interface Capability {
  name: string;
  description: string;
  schema: unknown;
}

/** What a connector declared when it last loaded. */
export interface Capabilities {
  events: Capability[];
  actions: Capability[];
  deliveries: Capability[];
  lookups: Capability[];
  listens: boolean;
  target_facts: boolean;
}

export interface Extension {
  /** The installation's ID, which a decision records. */
  id: string;
  name: string;
  /** The package the installation configures. */
  package: string;
  scope: ExtensionScope;
  /** The organisation or person that owns the installation; empty for the instance. */
  owner_id?: string;
  /** Whether the caller may change the installation. */
  editable: boolean;
  /** Whether the caller's organisation or person switched an inherited installation off. */
  overridden: boolean;
  /** The caller's scopes that switched it off. */
  overridden_by?: ExtensionScope[];
  /** The scopes the caller may switch an inherited installation off at. */
  can_override?: ExtensionScope[];
  state: string;
  error?: string;
  path?: string;
  url?: string;
  digest?: string;
  version?: string;
  contract?: string;
  group?: ExtensionGroup;
  egress: string[];
  env: string[];
  settings: Record<string, string>;
  settings_schema: SettingField[];
  credentials: Record<string, string>;
  /** An MCP server's declared tools, as it was accepted with them. */
  tools?: unknown;
  /** An MCP server's declared privileged effects; absent until declared. */
  effects?: ServerEffects;
  /** A connector's declarations; absent until it has loaded. */
  capabilities?: Capabilities;
  /** Whether the installation runs. */
  enabled?: boolean;
  /** The installation runs `version` whatever its package's default version is. */
  version_pinned?: boolean;
  /** Installed from the catalogue rather than accepted by path. */
  managed?: boolean;
  display_name?: string;
  description?: string;
  declared?: Grants | null;
  accepted?: Grants | null;
}

/** One package the instance accepted, with its versions, without the
 * configuration an installation gives it. */
export interface PackageView {
  id: string;
  name: string;
  contract: string;
  group: ExtensionGroup;
  display_name?: string;
  description?: string;
  /** The version installations run unless they pin one. */
  default_version: string;
  /** Installed from the catalogue rather than accepted by path. */
  managed: boolean;
  update_policy: "manual" | "auto";
  versions: PackageVersion[];
  accepted_at: string;
}

/** One version of a package. */
export interface PackageVersion {
  version: string;
  digest: string;
  declared: Grants;
  /** Null until the instance accepts the version. */
  accepted: Grants | null;
  settings: SettingField[];
  default: boolean;
  /** How many installations run this version. */
  installations: number;
  created_at: string;
}

/** One installation's configuration. A create names the package and the scope
 * that owns it; an update changes only what the installation is configured
 * with. */
export interface InstallationInput {
  package: string;
  name?: string;
  scope: ExtensionScope;
  settings?: Record<string, string>;
  egress?: string[];
  env?: string[];
  credentials?: Record<string, string>;
  url?: string;
  tools?: unknown;
  enabled: boolean;
  /** An accepted version to pin; omitted runs the package's default version. */
  version?: string;
}

export type InstallationUpdate = Omit<InstallationInput, "package" | "name" | "scope">;

/** What an extension may use: hosts it reaches, host variables it sees and
 * credential slots it is configured with. */
export interface Grants {
  egress: string[];
  env: string[];
  credentials: string[];
}

/** The grants an operator accepts for a version; an omitted list keeps what it declared. */
export interface GrantsInput {
  egress?: string[];
  env?: string[];
}

/** Installs a catalogue version in one step: fetch, accept, create and start. */
export interface CatalogueInstallInput extends GrantsInput {
  version?: string;
  scope?: ExtensionScope;
  installation?: string;
  settings?: Record<string, string>;
  credentials?: Record<string, string>;
  enabled: boolean;
}

/** One entry in a version's release notes. */
export interface CatalogueChange {
  kind: "added" | "changed" | "fixed" | "security" | "removed";
  text: string;
}

/** One version a catalogue offers. */
export interface CatalogueVersion {
  version: string;
  digest: string;
  grants: Grants;
  settings: SettingField[];
  /** Whether the instance has fetched this version. */
  registered: boolean;
  /** Release date, YYYY-MM-DD. */
  released?: string;
  changes: CatalogueChange[];
  /** The lowest archie release this version runs on. */
  min_archie?: string;
  /** False when `min_archie` is above the running archie release. */
  compatible: boolean;
  /** Grants this version adds to those accepted for the default version. */
  added_grants: Grants;
  /** Settings this version declares that the default version does not. */
  added_settings: { key: string; required: boolean }[];
}

/** One extension a signed catalogue offers, with every version it offers. */
export interface CatalogueEntry {
  name: string;
  display_name: string;
  description: string;
  contract: string;
  group: ExtensionGroup;
  latest: string;
  versions: CatalogueVersion[];
  installed: boolean;
  /** The version installations run unless they pin one. */
  default_version?: string;
  update_available: boolean;
  /** The highest accepted version below the default version. */
  rollback_version?: string;
}

/** Where the catalogue is read from and the key that signs it. */
export interface CatalogueSource {
  location: string;
  public_key: string;
  newest?: string;
}

export interface CatalogueSourceView {
  configured: boolean;
  default?: boolean;
  source?: CatalogueSource;
}

export interface CatalogueSourceInput {
  location: string;
  public_key: string;
}

export interface ServerEffects {
  privilege_change: boolean;
  secret_access: boolean;
}

export interface ExtensionInput {
  path?: string;
  sha256?: string;
  url?: string;
  egress?: string[];
  env?: string[];
  settings?: Record<string, string>;
  credentials?: Record<string, string>;
  tools?: unknown;
  effects?: ServerEffects;
}

/** One stop on the escalation path; the deadline is a Go duration string. */
export interface EscalationStep {
  account: string;
  deadline: string;
}

/**
 * The organisation settings. The server replaces all of them on save, so a page
 * that edits some sends back the rest as it read them.
 */
export interface OrgSettings {
  approval_deadline: string;
  default_owner: string;
  escalation: EscalationStep[];
  [other: string]: unknown;
}

export interface Credential {
  id: string;
  name: string;
  kind: string;
  scope: ExtensionScope;
  /** Per field: "stored", or "engine:key" for one a secret engine resolves. */
  fields: Record<string, string>;
}

export interface CredentialKind {
  kind: string;
  required: string[];
  optional?: string[];
}

export interface CredentialField {
  value?: string;
  engine?: string;
  key?: string;
}

export interface AgentModel {
  provider_id: string;
  model: string;
  /** Read from the provider, never sent when saving an alias. */
  provider?: string;
  class?: string;
  base_url?: string;
  api_key_credential_id?: string;
  api_key_credential?: string;
}

/** An endpoint models are called on. */
export interface ModelProvider {
  id: string;
  name: string;
  class: string;
  base_url?: string;
  api_key_credential_id?: string;
  api_key_credential?: string;
}

export interface ModelProviderInput {
  name: string;
  class: string;
  base_url?: string;
  api_key_credential_id?: string;
}

/** A model's list price in USD per million tokens. A missing field has no published price. */
export interface ModelCost {
  input?: number;
  output?: number;
  cache_read?: number;
  cache_write?: number;
}

/** A model found for a provider, in the catalogue or in the provider's own listing. */
export interface ProviderModel {
  id: string;
  name?: string;
  context_window?: number;
  max_output_tokens?: number;
  cost?: ModelCost;
  source: "catalogue" | "provider";
}

/** The models found for a provider; error says why its own listing is missing. */
export interface ProviderModels {
  models: ProviderModel[];
  error?: string;
}

export interface ModelClass {
  class: string;
  default_base_url?: string;
}

/** Which aliases workflows and chat may use; null lets them use any. */
export interface ModelPolicy {
  workflow_aliases: string[] | null;
  chat_aliases: string[] | null;
}

export type PolicyKind = "hard-rules" | "change-request";

export interface PolicyText {
  body: string;
  version: number;
  created_at?: string;
  created_by?: string;
  versions?: { version: number; created_at: string; created_by?: string }[];
}

/** Status is one value a list's rows report, with the label to show and the
 * tone to show it in. */
export interface Status {
  value: string;
  label: string;
  tone: string;
}

/** List is a list operation's body: the rows, the fields its filter compares
 * and the status values its rows report, all named by the server. */
export interface List<T> {
  items: T[];
  fields: string[];
  statuses?: Status[];
}

export interface Guard {
  name: string;
  installation_id?: string;
  package?: string;
  scope?: string;
  built_in?: boolean;
  version?: string;
  digest?: string;
  advisory: boolean;
  enabled?: boolean;
  state?: string;
  /** The state the server reports, one of a List's statuses. */
  status: string;
  error?: string;
  settings?: Record<string, string>;
  settings_schema?: SettingField[];
  latest?: { answer?: string; at?: string; model?: string; trusted?: boolean; advisory_reason?: string };
}

export interface ActionType {
  id: string;
  connector: string;
  action: string;
  target_kind?: string;
  environment?: string;
  level: string;
  default: string;
  count: number;
  decisions: number;
  last_decided_at?: string;
  tightened_at?: string;
  tightened_because?: string;
  reset_at?: string;
}

export interface ActionTypeDetail extends ActionType {
  history?: { at: string; level: string; run_id?: string; target?: string; approval?: string; answered_by?: string; answered_by_id?: string; refused_by?: string }[];
  autonomy_proposals?: {
    id: string;
    from: string;
    to: string;
    state: string;
    proposed_at: string;
    answered_by?: string;
    answered_by_id?: string;
  }[];
  resets?: { at: string; by: string; from: string; to: string }[];
}

/**
 * Subscribe to the server's event stream. Returns an unsubscribe function.
 * Reconnection is the browser's job via EventSource, but a closed stream is
 * surfaced to the caller so the UI can show it rather than silently freezing.
 */
export interface StreamFrame {
  topic: string;
  data: unknown;
}

/** One EventSource per tab. Re-creating it on Logs entry/exit carries the
 * last multi-topic cursor in ?since; native reconnects use Last-Event-ID. */
export function subscribeEvents(
  onFrame: (frame: StreamFrame, cursor: string) => void,
  onStateChange: (state: StreamState) => void,
  cursor = "",
  logs = false,
): () => void {
  const src = new EventSource(streamURL(cursor, logs));
  src.onopen = () => onStateChange("live");
  src.onerror = () => onStateChange(streamStateFor(src.readyState));
  src.onmessage = (event) => {
    try {
      onFrame(JSON.parse(event.data) as StreamFrame, event.lastEventId);
    } catch {
      /* a malformed frame should not kill the stream */
    }
  };
  return () => src.close();
}
