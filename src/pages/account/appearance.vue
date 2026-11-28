<script setup lang="ts">
definePage({
  name: "system-appearance",
  meta: {
    label: "Appearance",
    description: "Theme, density and motion.",
  },
});

import { storeToRefs } from "pinia";

import PageHeader from "@/base/PageHeader.vue";
import { SettingRow } from "@/components/ui/setting-row";
import { Switch } from "@/components/ui/switch";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import {
  type Density,
  type Motion,
  PRINT_WIDTHS,
  type PrintWidth,
  type Theme,
  useAppearanceStore,
} from "@/stores/appearance";
import { Section } from "@/components/ui/section";
import { ZoneSelect } from "@/components/ui/zone-select";

const appearance = useAppearanceStore();
const { density, motion, overscroll, printWidth, theme, timeZone, tooltipsEnabled } = storeToRefs(appearance);
const { setDensity, setMotion, setOverscroll, setPrintWidth, setTheme, setTimeZone, setTooltips } = appearance;

/**
 * Appearance: how the dashboard looks, on this browser. These preferences are
 * browser-local and apply immediately.
 */
function chooseTheme(value: unknown): void {
  if (value === "system" || value === "light" || value === "dark")
    setTheme(value as Theme);
}

function chooseDensity(value: unknown): void {
  if (value === "comfortable" || value === "compact")
    setDensity(value as Density);
}

function choosePrintWidth(value: unknown): void {
  if (PRINT_WIDTHS.includes(value as PrintWidth)) setPrintWidth(value as PrintWidth);
}

function chooseMotion(value: unknown): void {
  if (value === "system" || value === "reduced") setMotion(value as Motion);
}
</script>

<template>
  <div>
    <PageHeader title="Appearance" />

    <Section>
      <SettingRow label="Theme">
        <ToggleGroup type="single" variant="outline" :model-value="theme" aria-label="Theme" @update:model-value="chooseTheme">
          <ToggleGroupItem value="system">System</ToggleGroupItem>
          <ToggleGroupItem value="light">Light</ToggleGroupItem>
          <ToggleGroupItem value="dark">Dark</ToggleGroupItem>
        </ToggleGroup>
      </SettingRow>
      <SettingRow label="Density">
        <ToggleGroup type="single" variant="outline" :model-value="density" aria-label="Density" @update:model-value="chooseDensity">
          <ToggleGroupItem value="comfortable">Comfortable</ToggleGroupItem>
          <ToggleGroupItem value="compact">Compact</ToggleGroupItem>
        </ToggleGroup>
      </SettingRow>
      <SettingRow label="Motion">
        <ToggleGroup type="single" variant="outline" :model-value="motion" aria-label="Motion" @update:model-value="chooseMotion">
          <ToggleGroupItem value="system">System</ToggleGroupItem>
          <ToggleGroupItem value="reduced">Reduced</ToggleGroupItem>
        </ToggleGroup>
      </SettingRow>
      <SettingRow label="Time zone" for="appearance-zone">
        <ZoneSelect id="appearance-zone" :model-value="timeZone" empty-label="Browser" aria-label="Time zone" @update:model-value="setTimeZone" />
      </SettingRow>
      <SettingRow label="Tooltips">
        <Switch :model-value="tooltipsEnabled" aria-label="Tooltips" @update:model-value="setTooltips" />
      </SettingRow>
      <SettingRow label="Scroll past end">
        <Switch :model-value="overscroll" aria-label="Scroll past end" @update:model-value="setOverscroll" />
      </SettingRow>
      <SettingRow label="Print width">
        <ToggleGroup type="single" variant="outline" :model-value="printWidth" aria-label="Print width" @update:model-value="choosePrintWidth">
          <ToggleGroupItem value="window">Window</ToggleGroupItem>
          <ToggleGroupItem value="80">80</ToggleGroupItem>
          <ToggleGroupItem value="100">100</ToggleGroupItem>
          <ToggleGroupItem value="120">120</ToggleGroupItem>
        </ToggleGroup>
      </SettingRow>
    </Section>
  </div>
</template>
