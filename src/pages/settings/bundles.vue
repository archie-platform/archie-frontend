<script setup lang="ts">
import ActionError from "@/components/ui/action-error/ActionError.vue";
definePage({
  name: "settings-bundles",
  meta: {
    navPath: "/settings",
    settings: true,
    label: "Update sets",
    description: "Export, diff and apply immutable update sets.",
    section: "settings",
  },
});

import { Download, Upload } from "@lucide/vue";
import { computed, onMounted, ref } from "vue";

import CodeView from "@/base/CodeView.vue";
import PageHeader from "@/base/PageHeader.vue";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { MetadataList } from "@/components/ui/metadata-list";
import { ReadError } from "@/components/ui/read-error";
import { Section } from "@/components/ui/section";
import { SettingRow } from "@/components/ui/setting-row";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { Timestamp } from "@/components/ui/timestamp";
import { errors } from "@/copy/errors";
import {
  api,
  describeError,
  type UpdateSetApplyReply,
  type UpdateSetDiffReply,
  type UpdateSetExportReply,
} from "@/lib/api";

const exported = ref<UpdateSetExportReply | null>(null);
const exportBusy = ref(false);
const exportError = ref("");

const updateSetYaml = ref("");
const bindingsYaml = ref("");
const expectDigest = ref("");
const fileInput = ref<HTMLInputElement | null>(null);

const actionBusy = ref(false);
const actionError = ref("");
const diffResult = ref<UpdateSetDiffReply | null>(null);
const applyResult = ref<UpdateSetApplyReply | null>(null);
const confirmOpen = ref(false);

let exportAttempt = 0;
let actionAttempt = 0;

async function loadExport(): Promise<void> {
  const seq = ++exportAttempt;
  exportBusy.value = true;
  exportError.value = "";
  try {
    const reply = await api.exportUpdateSet();
    if (seq !== exportAttempt) return;
    exported.value = reply;
  } catch (cause) {
    if (seq !== exportAttempt) return;
    exportError.value = describeError(cause, errors.common.unknown);
  } finally {
    if (seq === exportAttempt) exportBusy.value = false;
  }
}

onMounted(() => {
  void loadExport();
});

const exportRows = computed(() => {
  if (!exported.value) return [];
  return [
    { label: "Schema version", value: exported.value.schema_version, mono: true },
    { label: "Digest", value: exported.value.digest, mono: true },
    { label: "Exported", value: exported.value.exported_at },
  ];
});

const exportYaml = computed(() => exported.value?.update_set_yaml ?? exported.value?.bundle_yaml ?? "");

function downloadExport(): void {
  if (!exported.value) return;
  const blob = new Blob([exportYaml.value], { type: "application/yaml;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `archie-update-set-${exported.value.digest.slice(0, 12)}.yaml`;
  link.click();
  URL.revokeObjectURL(url);
}

async function onFileChange(event: Event): Promise<void> {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  if (!file) return;
  updateSetYaml.value = await file.text();
  diffResult.value = null;
  applyResult.value = null;
  actionError.value = "";
  input.value = "";
}

async function runDiff(): Promise<void> {
  const seq = ++actionAttempt;
  actionBusy.value = true;
  actionError.value = "";
  diffResult.value = null;
  applyResult.value = null;
  try {
    const reply = await api.diffUpdateSet({ update_set_yaml: updateSetYaml.value });
    if (seq !== actionAttempt) return;
    diffResult.value = reply;
  } catch (cause) {
    if (seq !== actionAttempt) return;
    actionError.value = describeError(cause, errors.common.unknown);
  } finally {
    if (seq === actionAttempt) actionBusy.value = false;
  }
}

async function runApply(dryRun: boolean): Promise<void> {
  const seq = ++actionAttempt;
  actionBusy.value = true;
  actionError.value = "";
  diffResult.value = null;
  applyResult.value = null;
  try {
    const reply = await api.applyUpdateSet({
      update_set_yaml: updateSetYaml.value,
      bindings_yaml: bindingsYaml.value.trim() ? bindingsYaml.value : undefined,
      dry_run: dryRun,
      expect_digest: expectDigest.value.trim() || undefined,
    });
    if (seq !== actionAttempt) return;
    applyResult.value = reply;
    confirmOpen.value = false;
    if (reply.applied && !dryRun) {
      void loadExport();
    }
  } catch (cause) {
    if (seq !== actionAttempt) return;
    actionError.value = describeError(cause, errors.common.unknown);
    confirmOpen.value = false;
  } finally {
    if (seq === actionAttempt) actionBusy.value = false;
  }
}

const activeResult = computed(() => applyResult.value ?? diffResult.value);

const resultStatusLabel = computed(() => {
  if (applyResult.value) {
    if (applyResult.value.dry_run) return applyResult.value.empty ? "Dry run (no changes)" : "Dry run";
    return applyResult.value.applied ? "Applied" : "No changes";
  }
  if (diffResult.value) {
    return diffResult.value.empty ? "No changes" : "Diff ready";
  }
  return "";
});

const resultRows = computed(() => {
  if (!activeResult.value) return [];
  return [
    { label: "Status", value: resultStatusLabel.value },
    { label: "Digest", value: activeResult.value.digest, mono: true },
  ];
});
</script>

<template>
  <div>
    <PageHeader title="Update sets" />

    <Section title="Current update set">
      <template #action>
        <div class="flex flex-wrap items-center gap-2">
          <Button type="button" variant="outline" size="sm" :disabled="exportBusy" @click="loadExport">
            {{ exportBusy ? "Exporting…" : "Refresh" }}
          </Button>
          <Button v-if="exported" type="button" variant="outline" size="sm" @click="downloadExport">
            <Download class="size-4" /><span>Download YAML</span>
          </Button>
        </div>
      </template>

      <ReadError v-if="exportError" :message="exportError" retry-label="Retry" @retry="loadExport" />
      <div v-else-if="exportBusy && !exported" role="status" aria-label="Exporting update set" class="space-y-2 py-2">
        <Skeleton class="h-6 w-1/2" />
        <Skeleton class="h-40 w-full" />
      </div>
      <template v-else-if="exported">
        <MetadataList :rows="exportRows">
          <template #value="{ row }">
            <Timestamp v-if="row.label === 'Exported'" :at="exported.exported_at" />
            <span v-else>{{ row.value }}</span>
          </template>
        </MetadataList>
        <CodeView :code="exportYaml" lang="yaml" class="mt-4" />
      </template>
    </Section>

    <Section title="Apply update set">
      <SettingRow
        label="Update set YAML"
        for="update-set-yaml"
      >
        <div class="space-y-2">
          <div class="flex items-center gap-2">
            <input
              ref="fileInput"
              type="file"
              accept=".yaml,.yml,text/yaml,application/yaml"
              class="sr-only"
              @change="onFileChange"
            />
            <Button type="button" variant="outline" size="sm" @click="fileInput?.click()">
              <Upload class="size-4" /><span>Load file</span>
            </Button>
          </div>
          <Textarea
            id="update-set-yaml"
            v-model="updateSetYaml"
            rows="10"
            class="font-mono"
            placeholder="schema_version: v1"
          />
        </div>
      </SettingRow>

      <SettingRow
        label="Bindings YAML (optional)"
        for="bindings-yaml"
        hint="Stage constraints, checked before apply."
      >
        <Textarea
          id="bindings-yaml"
          v-model="bindingsYaml"
          rows="5"
          class="font-mono"
          placeholder="stage: staging"
        />
      </SettingRow>

      <SettingRow
        label="Expected digest (optional)"
        for="expect-digest"
        hint="Rejects apply if the parsed update set digest does not match."
      >
        <Input id="expect-digest" v-model="expectDigest" class="max-w-xl font-mono" placeholder="sha256 digest" />
      </SettingRow>

      <div class="flex flex-wrap items-center justify-end gap-2 border-t border-border pt-3">
        <Button type="button" variant="outline" :disabled="actionBusy || !updateSetYaml.trim()" @click="runDiff">Diff</Button>
        <Button type="button" variant="outline" :disabled="actionBusy || !updateSetYaml.trim()" @click="runApply(true)">Dry run</Button>
        <Button type="button" :disabled="actionBusy || !updateSetYaml.trim()" @click="confirmOpen = true">Apply update set</Button>
      </div>

      <ActionError v-if="actionError" :message="actionError" class="mt-3 text-caption text-danger" />

      <div v-if="activeResult" class="mt-4 space-y-3 border-t border-border pt-4">
        <div class="flex items-center gap-2">
          <Badge :variant="applyResult?.applied ? 'default' : 'secondary'">{{ resultStatusLabel }}</Badge>
        </div>
        <MetadataList :rows="resultRows" />
        <CodeView :code="activeResult.formatted || 'no changes\n'" lang="diff" />
      </div>
    </Section>

    <Dialog v-model:open="confirmOpen">
      <DialogContent class="max-h-[85vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Apply update set?</DialogTitle>
          <DialogDescription>
            This updates workflows, non-shipped access policies, judgement rules and action type metadata in this environment.
          </DialogDescription>
        </DialogHeader>
        <MetadataList v-if="activeResult" :rows="[{ label: 'Target digest', value: activeResult.digest, mono: true }]" />
        <CodeView
          v-if="activeResult"
          :code="activeResult.formatted || 'no changes\n'"
          lang="diff"
        />
        <DialogFooter>
          <Button type="button" variant="outline" :disabled="actionBusy" @click="confirmOpen = false">Cancel</Button>
          <Button type="button" :disabled="actionBusy" @click="runApply(false)">
            {{ actionBusy ? "Applying…" : "Confirm apply" }}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  </div>
</template>
