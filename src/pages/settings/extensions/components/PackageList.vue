<script setup lang="ts">
import { computed, onMounted, ref } from "vue";

import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { DataTable, type DataTableColumn } from "@/components/ui/data-table";
import { DropdownMenuItem } from "@/components/ui/dropdown-menu";
import { Empty, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { MoreMenu } from "@/components/ui/more-menu";
import { ReadError } from "@/components/ui/read-error";
import { Skeleton } from "@/components/ui/skeleton";
import { errors } from "@/copy/errors";
import { api, describeError, type ExtensionKind, type PackageView } from "@/lib/api";
import { useRead } from "@/lib/use-read";

/** The packages of one contract the instance accepted, which only run while
 * their binary has the accepted digest. */
const props = defineProps<{ kind: ExtensionKind; contract: string; noun: string }>();

const { data, error, reload } = useRead(() => api.packages());
onMounted(reload);

const rows = computed(() => (data.value ?? []).filter((pkg) => pkg.contract === props.contract));

const columns = computed<DataTableColumn<PackageView>[]>(() => [
  { id: "name", label: "Package", fixed: true, sort: (pkg) => pkg.name },
  { id: "version", label: "Version", hide: "sm", width: "8rem", sort: (pkg) => pkg.default_version },
  { id: "managed", label: "Source", hide: "sm", width: "10rem" },
  { id: "digest", label: "Digest", hidden: true, hide: "md", width: "18rem" },
]);

const busy = ref(false);
const actionError = ref("");

const removing = ref<PackageView | null>(null);
async function remove(): Promise<void> {
  if (!removing.value) return;
  busy.value = true;
  actionError.value = "";
  try {
    await api.removeExtension(props.kind, removing.value.name);
  } catch (cause) {
    actionError.value = describeError(cause, errors.common.unknown);
  } finally {
    removing.value = null;
    busy.value = false;
    await reload();
  }
}
</script>

<template>
  <div>
    <p v-if="actionError" role="alert" class="mb-2 text-caption text-danger">{{ actionError }}</p>
    <ReadError v-if="error" :message="error" retry-label="Retry" @retry="reload" />
    <div v-else-if="!data" role="status" :aria-label="`Loading ${noun}s`" class="space-y-2"><Skeleton class="h-8 w-full" /></div>
    <template v-else>
      <DataTable :columns="columns" :rows="rows" :row-key="(pkg) => pkg.name" :storage-key="`packages-${kind}`">
        <template #cell-name="{ row }">
          <span class="flex flex-wrap items-baseline gap-x-2">
            <span class="font-medium">{{ row.display_name || row.name }}</span>
            <span v-if="row.display_name && row.display_name.toLowerCase() !== row.name.toLowerCase()" class="font-mono text-caption text-fg-subtle">{{ row.name }}</span>
          </span>
        </template>
        <template #cell-version="{ row }">{{ row.default_version || "–" }}</template>
        <template #cell-managed="{ row }">
          <Badge :variant="row.managed ? 'outline' : 'idle'">{{ row.managed ? "Catalogue" : "By path" }}</Badge>
        </template>
        <template #cell-digest="{ row }"><span class="font-mono text-caption [overflow-wrap:anywhere]">{{ row.versions.find((v) => v.default)?.digest }}</span></template>
        <template #actions="{ row }">
          <MoreMenu :label="`${row.name} actions`">
            <DropdownMenuItem class="text-danger" @select="removing = row">Remove</DropdownMenuItem>
          </MoreMenu>
        </template>
        <template #empty><Empty><EmptyHeader><EmptyTitle>No {{ noun }}s</EmptyTitle></EmptyHeader></Empty></template>
      </DataTable>
    </template>

    <AlertDialog :open="!!removing" @update:open="(value) => { if (!value) removing = null; }">
      <AlertDialogContent>
        <AlertDialogHeader><AlertDialogTitle>Remove {{ removing?.name }}?</AlertDialogTitle></AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction :disabled="busy" @click="remove">Remove</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </div>
</template>
