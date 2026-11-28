<script setup lang="ts">
definePage({
  name: "org-policies",
  meta: {
    section: "org_policies",
    label: "Policies",
    navPath: "/org",
    description: "Access rules for the organisation.",
  },
});

import { Spinner } from "@/components/ui/spinner";
import { ReadError } from "@/components/ui/read-error";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Empty, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import PageHeader from "@/base/PageHeader.vue";
import { computed, onMounted, ref } from "vue";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Section } from "@/components/ui/section";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { api, describeError } from "@/lib/api";
import { errors } from "@/copy/errors";

type Level = "instance" | "org" | "workspace" | "object";

interface Policy {
  id: string;
  level: Level;
  org_id?: string;
  workspace_id?: string;
  object_kind?: string;
  object_id?: string;
  text: string;
}

const policies = ref<Policy[]>([]);
const shipped = ref<string[]>([]);
const error = ref<string | null>(null);
const saving = ref(false);
const loading = ref(true);

const blank = (): Policy => ({ id: "", level: "org", text: "" });
const draft = ref<Policy>(blank());
// The snapshot the draft was opened from; any difference is unsaved work.
const original = ref<Policy>(blank());
const editing = ref(false);
// True while the draft is a persisted policy: its id is then read-only, so
// Save can never write a second policy and leave the original in place.
const editingExisting = ref(false);

const dirty = computed(() => JSON.stringify(draft.value) !== JSON.stringify(original.value));

// Leaving a dirty draft (New, Edit on another row, Cancel) asks first.
const discardConfirm = ref(false);
let afterDiscard: (() => void) | null = null;

function openForm(next: () => void): void {
  if (dirty.value) {
    afterDiscard = next;
    discardConfirm.value = true;
  } else {
    next();
  }
}

function newPolicy(): void {
  openForm(() => {
    draft.value = blank();
    original.value = blank();
    editingExisting.value = false;
    saveError.value = "";
    editing.value = true;
  });
}

function cancel(): void {
  openForm(() => {
    draft.value = blank();
    original.value = blank();
    editingExisting.value = false;
    saveError.value = "";
    editing.value = false;
  });
}

function confirmDiscard(): void {
  const fn = afterDiscard;
  closeDiscard();
  fn?.();
}

function closeDiscard(): void {
  discardConfirm.value = false;
  afterDiscard = null;
}

const scope = (p: Policy) =>
  p.level === "workspace"
    ? p.workspace_id
    : p.level === "object"
      ? `${p.object_kind}/${p.object_id}`
      : "";

const canSave = computed(
  () =>
    draft.value.id.trim() !== "" &&
    draft.value.text.trim() !== "" &&
    (draft.value.level !== "workspace" || !!draft.value.workspace_id) &&
    (draft.value.level !== "object" ||
      (!!draft.value.object_kind && !!draft.value.object_id)),
);

async function load(): Promise<void> {
  loading.value = true;
  try {
    const response = await api.policies<{ policies: Policy[]; shipped: string[] }>();
    policies.value = response.policies;
    shipped.value = response.shipped;
    error.value = null;
  } catch (err) {
    error.value = describeError(err, errors.common.unknown);
  } finally {
    loading.value = false;
  }
}

function edit(p: Policy): void {
  openForm(() => {
    draft.value = { ...p };
    original.value = { ...p };
    editingExisting.value = true;
    saveError.value = "";
    editing.value = true;
  });
}

const saveError = ref("");
async function save(): Promise<void> {
  saveError.value = "";
  saving.value = true;
  try {
    await api.putPolicy(draft.value);
    draft.value = blank();
    original.value = blank();
    editing.value = false;
    editingExisting.value = false;
    await load();
  } catch (err) {
    saveError.value = describeError(err, errors.common.unknown);
  } finally {
    saving.value = false;
  }
}

const pending = ref<Policy | null>(null);
function isShipped(p: Policy): boolean {
  return p.level === "org" && shipped.value.includes(p.id);
}

async function remove(p: Policy): Promise<void> {
  try {
    await api.deletePolicy(p);
    await load();
  } catch (err) {
    error.value = describeError(err, errors.common.unknown);
  }
}

onMounted(load);
</script>

<template>
  <div>
    <PageHeader title="Policies" />

    <ReadError v-if="error" :message="error" retry-label="Retry" class="mb-4" @retry="load" />

    <Section>
      <template #action><Button size="sm" @click="newPolicy">New policy</Button></template>
      <div class="flex flex-col gap-3">
        <p v-if="loading" class="flex items-center gap-2 text-label text-fg-muted"><Spinner />Loading policies…</p>
        <Empty v-else-if="!error && !policies.length"><EmptyHeader><EmptyTitle>No policies yet</EmptyTitle></EmptyHeader></Empty>
        <div
          v-for="p in policies"
          :key="`${p.level}/${scope(p)}/${p.id}`"
          class="flex items-start justify-between gap-4 border-b pb-3 last:border-0"
        >
          <div class="min-w-0">
            <div class="flex items-center gap-2 text-label">
              <span class="font-mono font-medium">{{ p.id }}</span>
              <Badge variant="default">{{ p.level }}</Badge>
              <span v-if="scope(p)" class="font-mono text-fg-muted">{{ scope(p) }}</span>
              <Badge v-if="isShipped(p)" variant="ok">shipped</Badge>
            </div>
            <pre class="mt-1 overflow-x-auto text-caption text-fg-muted">{{ p.text }}</pre>
          </div>
          <div class="flex shrink-0 gap-2">
            <Button size="sm" variant="outline" @click="edit(p)">Edit</Button>
            <Button v-if="!isShipped(p)" size="sm" variant="outline" @click="pending = p">Delete</Button>
          </div>
        </div>
      </div>
    </Section>

    <Dialog :open="editing" @update:open="(value: boolean) => { if (!value) cancel(); }">
      <DialogContent class="flex max-h-[90dvh] flex-col overflow-hidden sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{{ draft.id || "New policy" }}</DialogTitle>
          <DialogDescription>Set the policy scope and Cedar expression.</DialogDescription>
        </DialogHeader>
        <form id="policy-editor" class="min-h-0 flex-1 space-y-3 overflow-y-auto p-1" @submit.prevent="save">
          <div class="flex flex-wrap gap-2">
            <Input v-model="draft.id" :readonly="editingExisting" placeholder="policy id" aria-label="Policy id" class="w-56" />
            <Select v-model="draft.level">
              <SelectTrigger class="w-40" aria-label="Level"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="instance">instance</SelectItem>
                <SelectItem value="org">org</SelectItem>
                <SelectItem value="workspace">workspace</SelectItem>
                <SelectItem value="object">object</SelectItem>
              </SelectContent>
            </Select>
            <Input
              v-if="draft.level === 'workspace'"
              v-model="draft.workspace_id"
              placeholder="workspace id"
              aria-label="Workspace id"
              class="w-48"
            />
            <template v-if="draft.level === 'object'">
              <Input v-model="draft.object_kind" placeholder="kind (secret, source...)" aria-label="Object kind" class="w-48" />
              <Input v-model="draft.object_id" placeholder="object id (a source's id)" aria-label="Object id" class="w-48" />
            </template>
          </div>
          <Textarea
            v-model="draft.text"
            class="min-h-40 font-mono text-caption"
            aria-label="Cedar policy"
            placeholder='permit(principal, action == Archie::Action::"read", resource);'
          />
          <ReadError v-if="saveError" :message="saveError" class="mb-2" />
        </form>
        <DialogFooter>
          <Button type="submit" form="policy-editor" :disabled="!canSave || saving">Save</Button>
          <Button type="button" variant="outline" @click="cancel">Cancel</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  </div>
<AlertDialog :open="discardConfirm" @update:open="(v: boolean) => { if (!v) closeDiscard(); }">
  <AlertDialogContent>
    <AlertDialogHeader>
      <AlertDialogTitle>Discard unsaved changes?</AlertDialogTitle>
      <AlertDialogDescription>The policy form has edits that have not been saved.</AlertDialogDescription>
    </AlertDialogHeader>
    <AlertDialogFooter>
      <AlertDialogCancel>Keep editing</AlertDialogCancel>
      <!-- The controlled discard action must consume the callback before closing the alert. -->
      <Button type="button" @click="confirmDiscard">Discard changes</Button>
    </AlertDialogFooter>
  </AlertDialogContent>
</AlertDialog>
<AlertDialog :open="pending !== null" @update:open="(v: boolean) => { if (!v) pending = null; }">
  <AlertDialogContent>
    <AlertDialogHeader>
      <AlertDialogTitle>Delete policy?</AlertDialogTitle>
      <AlertDialogDescription>Delete the policy "{{ pending?.id }}". This cannot be undone.</AlertDialogDescription>
    </AlertDialogHeader>
    <AlertDialogFooter>
      <AlertDialogCancel>Cancel</AlertDialogCancel>
      <AlertDialogAction @click="if (pending) { const p = pending; pending = null; void remove(p); }">Delete policy</AlertDialogAction>
    </AlertDialogFooter>
  </AlertDialogContent>
</AlertDialog>
</template>
