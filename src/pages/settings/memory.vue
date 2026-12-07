<script setup lang="ts">
definePage({
  name: "shared-memory",
  meta: {
    navPath: "/settings",
    settings: true,
    label: "Shared memory",
    description: "Notes shared with everyone, the proposals waiting for review, and their published versions.",
    section: "memory_admin",
  },
});

import { onMounted, ref } from "vue";

import PageHeader from "@/base/PageHeader.vue";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Empty, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { Item, ItemGroup } from "@/components/ui/item";
import { ReadError } from "@/components/ui/read-error";
import { Section } from "@/components/ui/section";
import { Textarea } from "@/components/ui/textarea";
import { Timestamp } from "@/components/ui/timestamp";
import { useAccountsStore } from "@/accounts/accounts";
import { errors } from "@/copy/errors";
import { api, describeError, type MemoryNote, type MemoryNoteVersion } from "@/lib/api";

const proposals = ref<MemoryNote[]>([]);
const published = ref<MemoryNote[]>([]);
// A shared note names its contributor, so the caller's own contribution reads
// as theirs.
const accounts = useAccountsStore();
const publisher = (note: MemoryNote): string =>
  note.shared_by && note.shared_by === accounts.status?.user?.id ? "You" : "";

const loading = ref(true);
const busy = ref(false);
const error = ref("");

// A reload started from an older action must not overwrite a newer answer.
let revision = 0;

const load = async (): Promise<void> => {
  const mine = ++revision;
  loading.value = true;
  try {
    const [waiting, org] = await Promise.all([api.noteProposals(), api.sharedNotes()]);
    if (mine !== revision) return;
    proposals.value = waiting?.notes ?? [];
    published.value = org?.notes ?? [];
    error.value = "";
  } catch (cause) {
    if (mine === revision) error.value = describeError(cause, errors.common.unknown);
  } finally {
    if (mine === revision) loading.value = false;
  }
};

const change = async (action: () => Promise<void>): Promise<void> => {
  busy.value = true;
  try {
    await action();
    await load();
  } catch (cause) {
    error.value = describeError(cause, errors.common.unknown);
  } finally {
    busy.value = false;
  }
};

const draft = ref("");
const publish = (): void => {
  void change(async () => {
    await api.publishNote(draft.value.trim());
    draft.value = "";
  });
};

const approve = (note: MemoryNote): void => {
  void change(() => api.publishProposal(note.id).then(() => undefined));
};

const revoking = ref<MemoryNote | null>(null);
const revokeOpen = ref(false);
const revoke = (): void => {
  const note = revoking.value;
  if (!note) return;
  void change(async () => {
    await api.revokeSharedNote(note.id);
    revokeOpen.value = false;
  });
};

const history = ref<MemoryNote | null>(null);
const versions = ref<MemoryNoteVersion[]>([]);
const historyOpen = ref(false);
const openHistory = (note: MemoryNote): void => {
  history.value = note;
  versions.value = [];
  historyOpen.value = true;
  void change(async () => {
    versions.value = (await api.noteVersions(note.id))?.versions ?? [];
  });
};

const rollback = (version: number): void => {
  const note = history.value;
  if (!note) return;
  void change(async () => {
    await api.rollbackNote(note.id, version);
    historyOpen.value = false;
  });
};

onMounted(() => {
  void accounts.load();
  void load();
});
</script>

<template>
  <div>
    <PageHeader title="Shared memory" />

    <ReadError v-if="error" :message="error" retry-label="Retry" class="mb-4" @retry="load" />

    <Section title="Proposals">
      <Empty v-if="!loading && !proposals.length && !error">
        <EmptyHeader><EmptyTitle>No proposals</EmptyTitle></EmptyHeader>
      </Empty>
      <ItemGroup v-if="proposals.length" aria-label="Proposals">
        <Item v-for="note in proposals" :key="note.id" as="li" variant="outline" size="xs">
          <span class="min-w-0 flex-1 break-words text-label">{{ note.text }}</span>
          <span class="text-caption text-fg-subtle">{{ publisher(note) }} <Timestamp :at="note.created_at" /></span>
          <Button size="sm" :disabled="busy" @click="approve(note)">Publish</Button>
          <Button variant="ghost" size="sm" class="text-danger" :disabled="busy" @click="revoking = note; revokeOpen = true">Discard</Button>
        </Item>
      </ItemGroup>
    </Section>

    <Section title="Published">
      <template #action>
        <form class="flex w-full flex-wrap items-end gap-2 sm:w-auto" @submit.prevent="publish">
          <Textarea v-model="draft" rows="2" class="min-w-0 flex-1 sm:w-64" aria-label="Note to publish" />
          <Button type="submit" size="sm" :disabled="busy || !draft.trim()">Publish</Button>
        </form>
      </template>
      <Empty v-if="!loading && !published.length && !error">
        <EmptyHeader><EmptyTitle>Nothing published</EmptyTitle></EmptyHeader>
      </Empty>
      <ItemGroup v-if="published.length" aria-label="Published notes">
        <Item v-for="note in published" :key="note.id" as="li" variant="outline" size="xs">
          <span class="min-w-0 flex-1 break-words text-label">{{ note.text }}</span>
          <span class="text-caption text-fg-subtle">Version {{ note.version }}</span>
          <span class="text-caption text-fg-subtle">{{ publisher(note) }} <Timestamp :at="note.created_at" /></span>
          <Button variant="ghost" size="sm" :disabled="busy" @click="openHistory(note)">Versions</Button>
          <Button variant="ghost" size="sm" class="text-danger" :disabled="busy" @click="revoking = note; revokeOpen = true">Revoke</Button>
        </Item>
      </ItemGroup>
    </Section>

    <Dialog v-model:open="historyOpen">
      <DialogContent>
        <DialogHeader><DialogTitle>Versions of this note</DialogTitle></DialogHeader>
        <ItemGroup v-if="versions.length" aria-label="Versions">
          <Item v-for="version in versions" :key="version.version" as="li" variant="outline" size="xs">
            <span class="min-w-0 flex-1 break-words text-label">{{ version.text }}</span>
            <span class="text-caption text-fg-subtle">Version {{ version.version }}</span>
            <span class="text-caption text-fg-subtle"><Timestamp :at="version.published_at" /></span>
            <Button size="sm" :disabled="busy || version.version === history?.version" @click="rollback(version.version)">Publish again</Button>
          </Item>
        </ItemGroup>
        <DialogFooter>
          <Button variant="ghost" @click="historyOpen = false">Close</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>

    <AlertDialog v-model:open="revokeOpen">
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Revoke this note?</AlertDialogTitle>
          <AlertDialogDescription>"{{ revoking?.text }}" stops being readable to everyone, and the removal is kept across a restore.</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction :disabled="busy" @click="revoke">Revoke</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </div>
</template>
