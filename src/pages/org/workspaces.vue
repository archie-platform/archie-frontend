<script setup lang="ts">
definePage({
  name: "org-workspaces",
  meta: {
    section: "org_workspaces",
    label: "Workspaces",
    navPath: "/org",
    description: "Groups of organisation work and resources.",
  },
});

import ActionError from "@/components/ui/action-error/ActionError.vue";
import { ReadError } from "@/components/ui/read-error";
import { Section } from "@/components/ui/section";
import { Skeleton } from "@/components/ui/skeleton";
import { storeToRefs } from "pinia";
import { computed, onMounted, ref } from "vue";
import { Pencil, Plus } from "@lucide/vue";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { DataTable, type DataTableColumn } from "@/components/ui/data-table";
import { Empty, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { Input } from "@/components/ui/input";
import { ApiError, api, describeError } from "@/lib/api";
import { errors } from "@/copy/errors";
import { useOrgStore } from "@/stores/org";
import type { OrgWorkspace } from "@/org/org";

/**
 * The org's workspaces: the division policies and records are scoped to. The
 * name is a label, so an owner can correct it without moving anything.
 */
const orgStore = useOrgStore();
const { org } = storeToRefs(orgStore);
const workspaces = ref<OrgWorkspace[]>([]);
const id = ref("");
const name = ref("");
const environment = ref("");
const error = ref("");
const loadError = ref("");
const loading = ref(true);
const busy = ref(false);

// A server that reports no role is the older one: it still lets any member
// create a workspace and has no rename route.
const canCreate = computed(() => !org.value?.role || org.value.role === "owner" || org.value.role === "admin");
const canRename = computed(() => typeof org.value?.version === "number" && org.value.role === "owner");

const columns: DataTableColumn<OrgWorkspace>[] = [
  { id: "id", label: "ID", fixed: true, width: "14rem" },
  { id: "name", label: "Name", fixed: true, width: "auto" },
  { id: "environment", label: "Environment", width: "11rem" },
];

async function load(): Promise<void> {
  if (!org.value) return;
  try {
    workspaces.value = (
      await api.orgWorkspaces<{ workspaces: OrgWorkspace[] }>(org.value.id)
    ).workspaces;
    loadError.value = "";
  } catch (cause) {
    loadError.value = describeError(cause, errors.common.unknown);
  }
}

onMounted(async () => {
  try {
    await orgStore.loadOrg();
    await load();
  } catch (cause) {
    loadError.value = describeError(cause, errors.common.unknown);
  } finally {
    loading.value = false;
  }
});

async function create(): Promise<void> {
  if (!org.value || !id.value.trim() || !name.value.trim()) return;
  busy.value = true;
  try {
    await api.createOrgWorkspace(org.value.id, {
      id: id.value.trim(),
      name: name.value.trim(),
      environment: environment.value.trim(),
    });
    id.value = "";
    name.value = "";
    environment.value = "";
    error.value = "";
    await load();
  } catch (cause) {
    error.value = describeError(cause, errors.common.unknown);
  } finally {
    busy.value = false;
  }
}

const renaming = ref<OrgWorkspace | null>(null);
const draft = ref("");
const renameError = ref("");
const renameBusy = ref(false);

function openRename(workspace: OrgWorkspace): void {
  renaming.value = workspace;
  draft.value = workspace.name;
  renameError.value = "";
}

function closeRename(open: boolean): void {
  if (!open) renaming.value = null;
}

async function rename(): Promise<void> {
  const workspace = renaming.value;
  const name = draft.value.trim();
  if (!org.value || !workspace || !name || renameBusy.value) return;
  renameBusy.value = true;
  renameError.value = "";
  try {
    const updated = (
      await api.renameOrgWorkspace<{ workspace: OrgWorkspace }>(
        org.value.id,
        workspace.id,
        { name, expected_version: workspace.version },
      )
    ).workspace;
    const at = workspaces.value.findIndex((w) => w.id === updated.id);
    if (at >= 0) workspaces.value[at] = updated;
    renaming.value = null;
  } catch (cause) {
    if (cause instanceof ApiError && cause.status === 409) {
      // Another tab changed it first. Reload so the current name and revision
      // are on screen, keep the draft, and let the operator decide.
      await load();
      const fresh = workspaces.value.find((w) => w.id === workspace.id);
      if (fresh) renaming.value = fresh;
      renameError.value = errors.org.rename.conflict(fresh?.name ?? workspace.name);
    } else {
      renameError.value = describeError(cause, errors.common.unknown);
    }
  } finally {
    renameBusy.value = false;
  }
}
</script>

<template>
  <div>

    <ReadError v-if="loadError" :message="loadError" retry-label="Retry" class="mb-4" @retry="load" />
    <template v-else>
      <ActionError v-if="error" :message="error" class="mb-4" />
      <Skeleton v-if="loading" class="h-16 w-full" />
      <DataTable
        v-else
        :columns="columns"
        :rows="workspaces"
        :row-key="(workspace) => workspace.id"
        storage-key="org-workspaces"
      >
        <template #cell-id="{ row }"><span class="font-mono text-caption">{{ row.id }}</span></template>
        <template #cell-name="{ row }"><span class="font-medium">{{ row.name }}</span></template>
        <template #cell-environment="{ row }"><span class="text-fg-subtle">{{ row.environment || "–" }}</span></template>
        <template v-if="canRename" #actions="{ row }">
          <Button
            variant="ghost"
            size="icon-sm"
            :aria-label="`Rename ${row.name}`"
            :title="`Rename ${row.name}`"
            @click="openRename(row)"
          ><Pencil /></Button>
        </template>
        <template #empty>
          <Empty class="py-6">
            <EmptyHeader>
              <EmptyTitle>No workspaces yet</EmptyTitle>
            </EmptyHeader>
          </Empty>
        </template>
      </DataTable>
    </template>

    <Section v-if="canCreate" title="New workspace">
      <form class="flex flex-wrap items-center gap-2" @submit.prevent="create">
        <Input v-model="id" class="w-40 font-mono" placeholder="id" aria-label="Workspace id" required />
        <Input v-model="name" class="w-56" maxlength="80" placeholder="Name" aria-label="Workspace name" required />
        <Input v-model="environment" class="w-40" placeholder="Environment" aria-label="Environment" />
        <Button type="submit" size="sm" :disabled="!id.trim() || !name.trim() || busy">
          <Plus data-icon="inline-start" /><span>Create</span></Button>
      </form>
    </Section>

    <Dialog :open="!!renaming" @update:open="closeRename">
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Rename workspace</DialogTitle>
        </DialogHeader>
        <form id="rename-workspace" class="flex flex-col gap-3" @submit.prevent="rename">
          <Input v-model="draft" maxlength="80" aria-label="Workspace name" required />
          <ActionError v-if="renameError" :message="renameError" />
        </form>
        <DialogFooter>
          <Button variant="outline" @click="renaming = null">Cancel</Button>
          <Button type="submit" form="rename-workspace" :disabled="!draft.trim() || renameBusy">Save</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  </div>
</template>
