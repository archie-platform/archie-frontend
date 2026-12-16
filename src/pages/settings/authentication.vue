<script setup lang="ts">
definePage({
  name: "authentication",
  meta: {
    navPath: "/settings",
    settings: true,
    label: "Authentication",
    description: "Instance URL, single sign-on providers and session lifetimes.",
    section: "settings",
  },
});

import { Check, Plus, Trash2 } from "@lucide/vue";
import { computed, onMounted, ref } from "vue";

import CodeView from "@/base/CodeView.vue";
import PageHeader from "@/base/PageHeader.vue";
import ChangedBy from "@/components/ChangedBy.vue";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ReadError } from "@/components/ui/read-error";
import { Section } from "@/components/ui/section";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { SettingRow } from "@/components/ui/setting-row";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { errors } from "@/copy/errors";
import { api, classifyActionError, describeError } from "@/lib/api";

interface Settings {
  public_url: string;
  oidc_issuer: string;
  oidc_audience: string;
  oidc_client_id: string;
  oidc_client_secret?: string;
  oidc_client_secret_set?: boolean;
  oidc_groups_claim?: string;
  oidc_role_map?: Record<string, string>;
  sso_only: boolean;
  session_idle_timeout_s: number;
  session_max_lifetime_s: number;
  trusted_proxies: string[];
  updated_at?: string;
  updated_by?: string;
}

interface RoleMappingRow {
  group: string;
  role: string;
}

const ROLES = ["owner", "admin", "developer", "viewer"] as const;

const value = ref<Settings>({
  public_url: "",
  oidc_issuer: "",
  oidc_audience: "",
  oidc_client_id: "",
  oidc_groups_claim: "",
  sso_only: false,
  session_idle_timeout_s: 0,
  session_max_lifetime_s: 0,
  trusted_proxies: [],
});
const clientSecret = ref("");
const roleMapRows = ref<RoleMappingRow[]>([]);
const loaded = ref(false);
const error = ref("");
const sessionExpired = ref(false);
const busy = ref(false);
const saved = ref(false);
const changed = ref<{ at?: string; by?: string }>({});

let loadAttempt = 0;

async function load(): Promise<void> {
  const attempt = ++loadAttempt;
  try {
    const data = await api.authentication<Settings>();
    if (attempt !== loadAttempt) return;
    value.value = {
      public_url: data.public_url ?? "",
      oidc_issuer: data.oidc_issuer ?? "",
      oidc_audience: data.oidc_audience ?? "",
      oidc_client_id: data.oidc_client_id ?? "",
      oidc_client_secret_set: Boolean(data.oidc_client_secret_set),
      oidc_groups_claim: data.oidc_groups_claim ?? "",
      oidc_role_map: data.oidc_role_map ?? {},
      sso_only: Boolean(data.sso_only),
      session_idle_timeout_s: data.session_idle_timeout_s ?? 0,
      session_max_lifetime_s: data.session_max_lifetime_s ?? 0,
      trusted_proxies: data.trusted_proxies ?? [],
    };
    roleMapRows.value = Object.entries(data.oidc_role_map ?? {}).map(([group, role]) => ({
      group,
      role,
    }));
    changed.value = { at: data.updated_at, by: data.updated_by };
    error.value = "";
    sessionExpired.value = false;
  } catch (cause) {
    if (attempt !== loadAttempt) return;
    error.value = describeError(cause, errors.common.unknown);
  } finally {
    if (attempt === loadAttempt) loaded.value = true;
  }
}
onMounted(load);

const proxyText = computed({
  get: () => value.value.trusted_proxies.join("\n"),
  set: (text: string | number) => {
    value.value.trusted_proxies = String(text).split("\n");
  },
});

const publicBase = computed(() => value.value.public_url.replace(/\/$/, ""));
const redirectURI = computed(() => `${publicBase.value}/oauth2/callback`);
const backchannelLogoutURI = computed(() => `${publicBase.value}/oauth2/backchannel-logout`);

function addRoleMapping(): void {
  roleMapRows.value.push({ group: "", role: "viewer" });
}

function removeRoleMapping(index: number): void {
  roleMapRows.value.splice(index, 1);
}

async function save(): Promise<void> {
  busy.value = true;
  error.value = "";
  sessionExpired.value = false;
  saved.value = false;
  try {
    const roleMap: Record<string, string> = {};
    for (const row of roleMapRows.value) {
      const group = row.group.trim();
      if (group && row.role) roleMap[group] = row.role;
    }
    const payload: Record<string, unknown> = {
      public_url: value.value.public_url,
      oidc_issuer: value.value.oidc_issuer,
      oidc_audience: value.value.oidc_audience,
      oidc_client_id: value.value.oidc_client_id,
      oidc_groups_claim: (value.value.oidc_groups_claim ?? "").trim(),
      oidc_role_map: roleMap,
      sso_only: value.value.sso_only,
      session_idle_timeout_s: Number(value.value.session_idle_timeout_s) || 0,
      session_max_lifetime_s: Number(value.value.session_max_lifetime_s) || 0,
      trusted_proxies: value.value.trusted_proxies,
    };
    if (clientSecret.value) {
      payload.oidc_client_secret = clientSecret.value;
    }
    await api.saveAuthentication(payload);
    clientSecret.value = "";
    await load();
    saved.value = true;
    setTimeout(() => (saved.value = false), 3000);
  } catch (cause) {
    error.value = describeError(cause, errors.common.unknown);
    sessionExpired.value = classifyActionError(cause).kind === "session-expired";
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <div>
    <PageHeader title="Authentication" />
    <ReadError v-if="error" :message="error" retry-label="Retry" class="mb-4" @retry="load">
      <a v-if="sessionExpired" class="underline" href="/?reauth=1"> Sign in again</a>
    </ReadError>
    <div v-else-if="!loaded" role="status" aria-label="Loading settings" class="space-y-2 py-2">
      <Skeleton class="h-8 w-full" />
      <Skeleton class="h-8 w-full" />
      <Skeleton class="h-24 w-full" />
    </div>
    <form v-if="loaded" @submit.prevent="save">
      <Section title="Instance URL">
        <SettingRow
          label="Public address"
          for="instance-url"
          hint="Requires HTTPS (or localhost). Fixed once a passkey is enrolled."
        >
          <Input id="instance-url" v-model="value.public_url" type="url" required />
        </SettingRow>
      </Section>

      <Section title="Reverse proxies">
        <SettingRow
          label="Trusted proxies"
          for="trusted-proxies"
          hint="One address or CIDR range per line."
        >
          <Textarea id="trusted-proxies" v-model="proxyText" rows="3" class="max-w-xl font-mono" placeholder="10.0.0.0/8" />
        </SettingRow>
      </Section>

      <Section title="OpenID Connect">
        <SettingRow label="Issuer URL" for="oidc-issuer">
          <Input id="oidc-issuer" v-model="value.oidc_issuer" type="url" placeholder="https://identity.example.com" />
        </SettingRow>
        <SettingRow label="Client ID" for="oidc-client">
          <Input id="oidc-client" v-model="value.oidc_client_id" />
        </SettingRow>
        <SettingRow
          label="Client secret"
          for="oidc-client-secret"
          hint="Confidential clients only. Stored encrypted; leave blank to keep an existing secret."
        >
          <div class="flex flex-wrap items-center gap-2">
            <Input
              id="oidc-client-secret"
              v-model="clientSecret"
              type="password"
              autocomplete="new-password"
              class="min-w-0 flex-1"
              :placeholder="value.oidc_client_secret_set ? 'Leave blank to keep existing secret' : 'Enter client secret'"
            />
            <Badge v-if="value.oidc_client_secret_set" variant="secondary">Configured</Badge>
          </div>
        </SettingRow>
        <SettingRow label="Access token audience" for="oidc-audience">
          <Input id="oidc-audience" v-model="value.oidc_audience" />
        </SettingRow>
        <SettingRow label="Groups claim" for="oidc-groups-claim" hint="The claim holding group names. Defaults to groups.">
          <Input id="oidc-groups-claim" v-model="value.oidc_groups_claim" placeholder="groups" />
        </SettingRow>
        <SettingRow label="Group role mappings">
          <div class="space-y-2">
            <div v-for="(row, index) in roleMapRows" :key="index" class="flex flex-wrap items-center gap-2">
              <Input
                v-model="row.group"
                :aria-label="`Group ${index + 1}`"
                placeholder="idp-group-name"
                class="min-w-40 flex-1 font-mono"
              />
              <Select v-model="row.role">
                <SelectTrigger class="w-36" :aria-label="`Role for group ${index + 1}`">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem v-for="role in ROLES" :key="role" :value="role">{{ role }}</SelectItem>
                </SelectContent>
              </Select>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                :aria-label="`Remove mapping ${index + 1}`"
                @click="removeRoleMapping(index)"
              >
                <Trash2 class="size-4" />
              </Button>
            </div>
            <Button type="button" variant="outline" size="sm" @click="addRoleMapping">
              <Plus class="size-4" /><span>Add mapping</span>
            </Button>
          </div>
        </SettingRow>
        <SettingRow label="Redirect URI" hint="Add permitted people in Organisation → Members.">
          <CodeView :code="redirectURI" />
        </SettingRow>
        <SettingRow label="Back-channel logout URI">
          <CodeView :code="backchannelLogoutURI" />
        </SettingRow>
      </Section>

      <Section title="Sessions">
        <SettingRow
          label="Require single sign-on"
          for="sso-only"
          hint="Requires an identity provider. Blocks password and passkey sign-in."
        >
          <Switch
            id="sso-only"
            :model-value="value.sso_only"
            @update:model-value="(on) => (value.sso_only = on)"
          />
        </SettingRow>
        <SettingRow
          label="Idle timeout (seconds)"
          for="session-idle-timeout"
          hint="Idle time before a session expires. 0 uses the default."
        >
          <Input
            id="session-idle-timeout"
            v-model.number="value.session_idle_timeout_s"
            type="number"
            min="0"
            step="1"
            class="max-w-xs"
          />
        </SettingRow>
        <SettingRow
          label="Maximum lifetime (seconds)"
          for="session-max-lifetime"
          hint="Longest session before signing in again is required. 0 uses the default."
        >
          <Input
            id="session-max-lifetime"
            v-model.number="value.session_max_lifetime_s"
            type="number"
            min="0"
            step="1"
            class="max-w-xs"
          />
        </SettingRow>
        <div class="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
          <ChangedBy :at="changed.at" :by="changed.by" />
          <div class="ml-auto flex items-center gap-2">
            <Check v-if="saved" role="status" aria-label="Saved" class="size-4 text-fg-muted" />
            <Button type="submit" :disabled="busy">Save</Button>
          </div>
        </div>
      </Section>
    </form>
  </div>
</template>
