<script setup lang="ts">
import ActionError from "@/components/ui/action-error/ActionError.vue";
import { onMounted, ref } from "vue";

import CodeView from "@/base/CodeView.vue";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { MetadataList } from "@/components/ui/metadata-list";
import { ReadError } from "@/components/ui/read-error";
import { Section } from "@/components/ui/section";
import { Skeleton } from "@/components/ui/skeleton";
import { errors } from "@/copy/errors";
import { api, describeError, type AdminTokenRotated } from "@/lib/api";
import { useRead } from "@/lib/use-read";

/** How the instance started: the bootstrap admin token and whether
 * credentials can be sealed. Rotating the token is irreversible, so it asks
 * first and shows the new token once. */
const { data, error, reload } = useRead(() => api.systemBootstrap());
onMounted(reload);

const confirming = ref(false);
const busy = ref(false);
const rotateError = ref("");
const rotated = ref<AdminTokenRotated | null>(null);

async function rotate(): Promise<void> {
  busy.value = true;
  rotateError.value = "";
  try {
    rotated.value = await api.rotateAdminToken();
    confirming.value = false;
    await reload();
  } catch (cause) {
    rotateError.value = describeError(cause, errors.common.unknown);
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <Section title="Startup">
    <ReadError v-if="error && !data" :message="error" retry-label="Retry" @retry="reload" />
    <Skeleton v-else-if="!data" class="h-12 w-full" />
    <template v-else>
      <MetadataList
        :rows="[
          { label: 'Admin token', value: data.admin_token_set ? 'In force' : 'Not set' },
          { label: 'Token source', value: data.admin_token_source === 'control_plane' ? 'Rotated here' : 'Configuration file' },
          { label: 'Credential sealing', value: data.sealing_identity_set ? 'Configured' : 'No sealing identity' },
        ]"
      />
      <p v-if="!data.sealing_identity_set" class="mt-3 text-caption text-warn">
        Credentials cannot be stored until an age identity is configured.
      </p>
      <div class="mt-3 flex flex-wrap items-center gap-2">
        <Button variant="outline" size="sm" :disabled="busy || !data.admin_token_set" @click="confirming = true">Rotate admin token</Button>
        <Badge v-if="data.admin_token_source === 'control_plane'" variant="outline">Rotated here</Badge>
      </div>
      <ActionError v-if="rotateError" :message="rotateError" class="mt-2 text-caption text-danger" />
      <div v-if="rotated" class="mt-3">
        <p class="mb-1 text-label">New admin token <Badge variant="warn">Shown once</Badge></p>
        <p class="mb-2 text-caption text-fg-muted">The previous token stops working now.</p>
        <CodeView :code="rotated.token" />
      </div>
    </template>

    <AlertDialog :open="confirming" @update:open="(value) => { if (!value) confirming = false; }">
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Rotate the admin token?</AlertDialogTitle>
          <AlertDialogDescription>The previous token stops working immediately. The new token is shown once.</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction :disabled="busy" @click="rotate">Rotate</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </Section>
</template>
