<script setup lang="ts">
import { Spinner } from "@/components/ui/spinner";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import {
  ClipboardPaste,
  Pencil,
  Tag,
  Trash2,
  TriangleAlert,
} from "@lucide/vue";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
  Empty,
  EmptyHeader,
  EmptyTitle,
} from "@/components/ui/empty";
import { Section } from "@/components/ui/section";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import EventTypeDialog from "@/pages/events/inspector/components/EventTypeDialog.vue";
import {
  confirmDelete,
  editEventType,
  eventTypes,
  eventTypesEnabled,
  eventTypesError,
  eventTypesLoading,
  nameProposal,
  pasteExample,
  sourceLabel,
  pendingDelete,
  proposals,
} from "@/pages/events/inspector/lib/event-type-state";
import { ruleSummary } from "@/pages/events/inspector/lib/event-types";

/**
 * Proposed event types (groups of unidentified captures sharing a structure)
 * and the named ones. Naming a proposal or pasting an example payload creates
 * a type; a later event matching it is identified as it on arrival.
 */
function fieldCount(schema: Record<string, string> | null | undefined): number {
  return schema ? Object.keys(schema).length : 0;
}
</script>

<template>
  <Section v-if="eventTypesEnabled" title="Event types" class="mb-0">
    <template #action>
      <Button variant="outline" size="sm" @click="pasteExample()"
        ><ClipboardPaste />From payload</Button
      >
    </template>
    <div class="flex flex-col gap-6">
      <Alert v-if="eventTypesError" variant="destructive">
        <TriangleAlert />
        <AlertTitle>Event types</AlertTitle>
        <AlertDescription>{{ eventTypesError }}</AlertDescription>
      </Alert>

      <Table v-if="proposals.length">
        <TableHeader>
          <TableRow>
            <TableHead>Proposed · source</TableHead>
            <TableHead class="w-20 text-right">Events</TableHead>
            <TableHead class="w-20 text-right">Fields</TableHead>
            <TableHead>Rule</TableHead>
            <TableHead class="w-24"
              ><span class="sr-only">Name</span></TableHead
            >
          </TableRow>
        </TableHeader>
        <TableBody>
          <TableRow v-for="p in proposals" :key="p.source_id + p.key">
            <TableCell class="font-mono">{{
              sourceLabel(p.source_id) || "(unknown)"
            }}</TableCell>
            <TableCell class="text-right tabular-nums">{{ p.count }}</TableCell>
            <TableCell class="text-right tabular-nums">{{
              fieldCount(p.schema)
            }}</TableCell>
            <TableCell class="font-mono text-caption"
              ><Tooltip><TooltipTrigger as-child><span tabindex="0" class="block max-w-96 truncate">{{ ruleSummary(p.rule) }}</span></TooltipTrigger><TooltipContent>{{ ruleSummary(p.rule) }}</TooltipContent></Tooltip
              ></TableCell
            >
            <TableCell class="text-right">
              <Button variant="outline" size="sm" @click="nameProposal(p)"
                ><Tag />Name</Button
              >
            </TableCell>
          </TableRow>
        </TableBody>
      </Table>

      <Table v-if="eventTypes.length">
        <TableHeader>
          <TableRow>
            <TableHead>Source</TableHead>
            <TableHead>Name</TableHead>
            <TableHead>Rule</TableHead>
            <TableHead class="w-20"
              ><span class="sr-only">Actions</span></TableHead
            >
          </TableRow>
        </TableHeader>
        <TableBody>
          <TableRow v-for="t in eventTypes" :key="t.id">
            <TableCell class="font-mono">{{ t.source }}</TableCell>
            <TableCell>{{ t.name }}</TableCell>
            <TableCell class="font-mono text-caption"
              ><Tooltip><TooltipTrigger as-child><span tabindex="0" class="block max-w-96 truncate">{{ ruleSummary(t.rule) }}</span></TooltipTrigger><TooltipContent>{{ ruleSummary(t.rule) }}</TooltipContent></Tooltip
              ></TableCell
            >
            <TableCell class="text-right whitespace-nowrap">
              <Button
                variant="ghost"
                size="icon-sm"
                :aria-label="`Edit ${t.name}`"
                @click="editEventType(t)"
                ><Pencil
              /></Button>
              <Button
                variant="ghost"
                size="icon-sm"
                :aria-label="`Delete ${t.name}`"
                @click="pendingDelete = t"
                ><Trash2
              /></Button>
            </TableCell>
          </TableRow>
        </TableBody>
      </Table>

      <p v-if="eventTypesLoading" class="flex items-center gap-2 text-label text-fg-muted"><Spinner />Loading event types…</p>

      <Empty v-else-if="!eventTypesError && !proposals.length && !eventTypes.length">
        <EmptyHeader>
          <EmptyTitle>No event types yet</EmptyTitle>
        </EmptyHeader>
      </Empty>
    </div>
  </Section>
  <EventTypeDialog />
  <AlertDialog
    :open="pendingDelete !== null"
    @update:open="
      (open) => {
        if (!open) pendingDelete = null;
      }
    "
  >
    <AlertDialogContent>
      <AlertDialogHeader>
        <AlertDialogTitle>Delete this event type?</AlertDialogTitle>
        <AlertDialogDescription>Events matching "{{ pendingDelete?.name }}" will arrive unidentified
          and will not dispatch.</AlertDialogDescription>
      </AlertDialogHeader>
      <AlertDialogFooter>
        <AlertDialogCancel>Cancel</AlertDialogCancel>
        <AlertDialogAction variant="destructive" @click="confirmDelete"
          >Delete</AlertDialogAction
        >
      </AlertDialogFooter>
    </AlertDialogContent>
  </AlertDialog>
</template>
