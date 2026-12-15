<script setup lang="ts">
import { Copy, Ellipsis, Pencil, Trash2 } from "@lucide/vue";
import { computed, ref } from "vue";
import { toast } from "vue-sonner";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Popover, PopoverAnchor, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Separator } from "@/components/ui/separator";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { errors } from "@/copy/errors";
import { describeError } from "@/lib/api";
import { useEscapeLayer } from "./escape";
import { currentSession, deleteSession, messages, modelError, renameSession, statusText } from "./state";

/**
 * The bar's "More" menu: actions on the open conversation, then the chat's
 * status and any reason no model can answer.
 */
const open = ref(false);
const renameOpen = ref(false);
const confirmDelete = ref(false);
// Each layer owns Escape while open, so closing it leaves the dock open.
useEscapeLayer(open);
useEscapeLayer(renameOpen);
useEscapeLayer(confirmDelete);

const title = ref("");
const status = computed(() => (statusText.value === "Ready" ? "" : statusText.value));

// Reply text is already Markdown, so the transcript is the messages under a
// heading per speaker. Tool-only replies have no text to copy.
async function copyMarkdown(): Promise<void> {
  open.value = false;
  const text = messages.value
    .filter((m) => m.text.trim())
    .map((m) => `### ${m.from === "web" ? "You" : "Archie"}\n\n${m.text.trim()}`)
    .join("\n\n");
  if (!text) {
    toast.error(errors.chat.session.nothingToCopy);
    return;
  }
  try {
    await navigator.clipboard.writeText(text);
  } catch (err) {
    toast.error(errors.chat.session.copyFailed(describeError(err, errors.chat.session.clipboardUnavailable)));
    return;
  }
  toast.success("Copied as Markdown");
}

function askRename(): void {
  open.value = false;
  title.value = "";
  renameOpen.value = true;
}

function submitRename(): void {
  const value = title.value.trim();
  renameOpen.value = false;
  if (value) void renameSession(value);
}

function askDelete(): void {
  open.value = false;
  confirmDelete.value = true;
}

function remove(): void {
  confirmDelete.value = false;
  void deleteSession();
}
</script>

<template>
  <Popover v-if="currentSession || status || modelError" v-model:open="open">
    <!-- The anchor sits outside the tooltip chain on purpose: nested inside
         TooltipTrigger, the popper anchor ref resolves to a component object
         rather than the button, the content is never positioned, and the menu
         stays parked off-screen. -->
    <PopoverAnchor as-child>
      <Tooltip>
        <TooltipTrigger as-child>
          <PopoverTrigger as-child>
            <Button variant="ghost" size="icon-sm" class="flex-none" aria-label="Conversation actions">
              <Ellipsis />
            </Button>
          </PopoverTrigger>
        </TooltipTrigger>
        <TooltipContent>Conversation actions</TooltipContent>
      </Tooltip>
    </PopoverAnchor>
    <PopoverContent align="end" class="grid w-64 gap-0.5 p-1">
      <template v-if="currentSession">
        <Button variant="ghost" size="sm" class="justify-start" @click="askRename">
          <Pencil data-icon="inline-start" />Rename
        </Button>
        <Button variant="ghost" size="sm" class="justify-start" @click="copyMarkdown">
          <Copy data-icon="inline-start" />Copy as Markdown
        </Button>
        <Button variant="ghost" size="sm" class="justify-start text-destructive" @click="askDelete">
          <Trash2 data-icon="inline-start" />Delete
        </Button>
      </template>
      <template v-if="status || modelError">
        <Separator v-if="currentSession" class="my-1" />
        <div class="grid gap-1 p-1">
          <span v-if="status" class="text-caption text-fg-subtle">{{ status }}</span>
          <span v-if="modelError" class="text-caption text-destructive">{{ modelError }}</span>
        </div>
      </template>
    </PopoverContent>
  </Popover>
  <Dialog v-model:open="renameOpen">
    <DialogContent>
      <DialogHeader><DialogTitle>Session title</DialogTitle></DialogHeader>
      <Input v-model="title" aria-label="Session title" @keydown.enter.prevent="submitRename" />
      <DialogFooter>
        <Button variant="ghost" @click="renameOpen = false">Cancel</Button>
        <Button :disabled="!title.trim()" @click="submitRename">OK</Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
  <Dialog v-model:open="confirmDelete">
    <DialogContent>
      <DialogHeader><DialogTitle>Delete this conversation?</DialogTitle></DialogHeader>
      <DialogFooter>
        <Button variant="ghost" @click="confirmDelete = false">Cancel</Button>
        <Button variant="destructive" @click="remove">Delete</Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>
