<script setup lang="ts">
import { Ellipsis } from "@lucide/vue";

import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";

/** The overflow actions of a row or panel, behind one ellipsis button. */
withDefaults(defineProps<{ label?: string; align?: "start" | "end" }>(), { label: "More", align: "end" });
</script>

<template>
  <DropdownMenu>
    <DropdownMenuTrigger as-child>
      <Button type="button" variant="ghost" size="icon-sm" :aria-label="label" :title="label"><Ellipsis /></Button>
    </DropdownMenuTrigger>
    <DropdownMenuContent :align="align" class="min-w-44">
      <slot />
    </DropdownMenuContent>
  </DropdownMenu>
</template>
