<script setup lang="ts">
import { ChevronDown } from "@lucide/vue";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DataTable, type DataTableColumn } from "@/components/ui/data-table";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Section } from "@/components/ui/section";
import { Timestamp } from "@/components/ui/timestamp";
import type { ConnectorHealth, HealthCheck } from "@/lib/api";

defineProps<{ checks: HealthCheck[] | null; connectors: ConnectorHealth[] | null }>();

const contract: Record<string, string> = {
  connector: "Connector",
  secretengine: "Secret engine",
  guard: "Guard",
  mcp: "MCP server",
};

const moduleColumns: DataTableColumn<HealthCheck>[] = [
  { id: "name", label: "Module", fixed: true },
  { id: "state", label: "State" },
];
const connectorColumns: DataTableColumn<ConnectorHealth>[] = [
  { id: "name", label: "Connector", fixed: true },
  { id: "kind", label: "Kind" },
  { id: "failed", label: "Failed", hidden: true },
  { id: "state", label: "State" },
];
</script>

<template>
  <Section title="Modules">
    <DataTable :columns="moduleColumns" :rows="checks ?? []" :row-key="(row) => row.name" storage-key="status.modules">
      <template #cell-name="{ row }"><span class="font-mono">{{ row.name }}</span></template>
      <template #cell-state="{ row }">
        <Popover v-if="!row.healthy">
          <PopoverTrigger as-child>
            <Button type="button" variant="ghost" class="h-auto rounded-sm p-0" :aria-label="`Why ${row.name} is unhealthy`">
              <Badge variant="danger">unhealthy<ChevronDown data-icon="inline-end" /></Badge>
            </Button>
          </PopoverTrigger>
          <PopoverContent align="start" class="w-96 max-w-[calc(100vw-2rem)] space-y-1 text-label">
            <p class="whitespace-pre-line break-words">{{ row.error }}</p>
          </PopoverContent>
        </Popover>
        <Badge v-else variant="ok">healthy</Badge>
      </template>
    </DataTable>
  </Section>
  <Section v-if="connectors?.length" title="Connectors">
    <DataTable :columns="connectorColumns" :rows="connectors ?? []" :row-key="(row) => row.name" storage-key="status.connectors">
      <template #cell-name="{ row }"><span class="font-mono">{{ row.name }}</span></template>
      <template #cell-kind="{ row }"><span class="text-fg-muted">{{ contract[row.contract] ?? row.contract }}</span></template>
      <template #cell-failed="{ row }"><Timestamp v-if="row.failed_at" :at="row.failed_at" class="text-fg-muted" /></template>
      <template #cell-state="{ row }">
        <Popover v-if="!row.healthy">
          <PopoverTrigger as-child>
            <Button type="button" variant="ghost" class="h-auto rounded-sm p-0" :aria-label="`Why ${row.name} failed`">
              <Badge variant="danger">failed<ChevronDown data-icon="inline-end" /></Badge>
            </Button>
          </PopoverTrigger>
          <PopoverContent align="start" class="w-96 max-w-[calc(100vw-2rem)] space-y-1 text-label">
            <p class="whitespace-pre-line break-words">{{ row.error }}</p>
          </PopoverContent>
        </Popover>
        <Badge v-else variant="ok">ready</Badge>
      </template>
    </DataTable>
  </Section>
</template>
