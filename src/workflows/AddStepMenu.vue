<script setup lang="ts">
import { Button } from "@/components/ui/button";
import { Plus } from "@lucide/vue";

import { DropdownMenu, DropdownMenuContent, DropdownMenuLabel, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import StepTypeItems from "./StepTypeItems.vue";

defineProps<{ types: string[]; label?: string }>();
const emit = defineEmits<{ pick: [string] }>();
</script>

<template>
  <DropdownMenu>
    <DropdownMenuTrigger as-child>
      <Button
        variant="outline"
        size="icon-xs"
        class="nodrag nopan bg-card"
        :aria-label="label ?? 'Add a step here'"
        :title="label ?? 'Add a step here'"
      >
        <Plus />
      </Button>
    </DropdownMenuTrigger>
    <DropdownMenuContent class="w-52" align="center">
      <DropdownMenuLabel>{{ label ?? "Add a step here" }}</DropdownMenuLabel>
      <StepTypeItems :types="types" @pick="emit('pick', $event)" />
    </DropdownMenuContent>
  </DropdownMenu>
</template>
