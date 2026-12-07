<script setup lang="ts">
import { ChevronDown, ChevronUp, GripVertical, PanelLeft, PanelRight, PictureInPicture2 } from "@lucide/vue";
import { createReusableTemplate, useEventListener } from "@vueuse/core";
import { computed, ref, watch } from "vue";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { useLiveResource } from "@/stores/session";
import ChatBar from "./ChatBar.vue";
import ChatComposer from "./ChatComposer.vue";
import ChatTranscript from "./ChatTranscript.vue";
import { MIN_H, MIN_W, RESIZE_DIRS, handleOrientation, handleValue, type DockMode, type ResizeDir } from "./ChatDockLayout";
import { useDockWindow } from "./dock-window";
import { escapeOwnedByLayer, useEscapeLayer } from "./escape";
import { dockExpanded, isSending, reloadTranscript, useChat } from "./state";
import { setDockOpen, unseenCount } from "./unseen";

/**
 * Chat is a window docked to every page, not a route: the operator asks Archie
 * about the page they are already on, so navigating must not reset it, and it
 * must not replace the work that prompted the question. The agent is told
 * which page that is.
 *
 * It is the composer alone until the operator focuses it or a turn starts, then
 * the conversation opens above it. Hiding the conversation leaves the bar where
 * it was. It is deliberately not a modal: no scrim, no scroll lock, no focus
 * trap.
 *
 * On a desktop-width screen the expanded conversation opens in the pinned
 * split: the page reflows beside it, so it never covers the table or the
 * button under discussion. The header drags it once it floats, all eight edges
 * and corners resize it (pointer and keyboard), and dragging near a side edge
 * shows the pinned split again, committing on release. The header's position
 * menu picks Left, Float or Right outright. Ctrl+/ toggles the window, Escape
 * collapses it, and the collapsed bar stays where it was and drags too. The
 * layout (mode, x, y, width, height) is stored per browser.
 *
 * On a phone-width screen the dock opens as the full-width bottom bar and is
 * hidden while closed, so a closed composer never covers the page's last rows:
 * it rides above the on-screen keyboard, which iOS does not resize the page for,
 * and swiping down on the conversation header closes it. No float or resize
 * handles exist below the desktop breakpoint.
 *
 * Closed, the topbar's chat button carries the count of replies that landed
 * while it was closed.
 *
 * It stays mounted, so the session and any turn in flight survive a navigation.
 * It is mounted outside the app shell: `.shell`'s backdrop-filter makes it a
 * containing block for `position: fixed`, so a bar nested inside would anchor to
 * the shell and ride off the bottom of a long page.
 */
useChat();

// An action approved after its turn ended reports its outcome here. The dock stays
// mounted while collapsed, so a reply that lands then is still read and counted.
useLiveResource("chat", () => void reloadTranscript());

const expanded = dockExpanded;
watch(expanded, setDockOpen, { immediate: true });

// Nothing outside the dock closes it: every navigation control is outside it,
// so a click-outside dismissal turned navigation into a collapse and read as a
// lost conversation. Hide, swipe down, Escape and Ctrl+/ are the only ways to
// collapse.
watch(isSending, (sending) => {
  if (sending) expanded.value = true;
});

// Ctrl+/ toggles the dock; Escape collapses it. A focused control that
// handled Escape itself (the composer's menu, the topbar search) calls
// preventDefault, and an open popover inside the dock owns Escape, so
// dismissing either never collapses the dock too.
useEventListener(document, "keydown", (event: KeyboardEvent) => {
  if (event.defaultPrevented) return;
  if ((event.ctrlKey || event.metaKey) && event.key === "/") {
    event.preventDefault();
    expanded.value = !expanded.value;
  } else if (event.key === "Escape" && expanded.value && !escapeOwnedByLayer()) {
    expanded.value = false;
  }
});

const dock = ref<HTMLElement | null>(null);
const header = ref<HTMLElement | null>(null);
const bar = ref<HTMLElement | null>(null);
const {
  desktop,
  vw,
  vh,
  mode,
  pinned,
  pinW,
  pinMax,
  winRect,
  wrapStyle,
  visibleHeight,
  dragging,
  resizing,
  snapTarget,
  setMode,
  togglePin,
  moveByKey,
  resizeByKey,
  resizePinByKey,
} = useDockWindow({ dock, header, bar }, expanded);

const [DefineMoveHandle, MoveHandle] = createReusableTemplate();

const MODES: { mode: DockMode; label: string; icon: typeof PanelLeft }[] = [
  { mode: "left", label: "Left", icon: PanelLeft },
  { mode: "float", label: "Float", icon: PictureInPicture2 },
  { mode: "right", label: "Right", icon: PanelRight },
];
const positionOpen = ref(false);
useEscapeLayer(positionOpen);

function onBarFocusIn(event: FocusEvent): void {
  const target = event.target as HTMLElement | null;
  if (target?.closest("[data-move-handle]")) return;
  expanded.value = true;
}

const HANDLE_CLASS: Record<ResizeDir, string> = {
  n: "top-[-3px] left-3.5 right-3.5 h-2 cursor-ns-resize",
  s: "bottom-[-3px] left-3.5 right-3.5 h-2 cursor-ns-resize",
  e: "right-[-3px] top-3.5 bottom-3.5 w-2 cursor-ew-resize",
  w: "left-[-3px] top-3.5 bottom-3.5 w-2 cursor-ew-resize",
  ne: "top-0 right-0 size-3.5 cursor-nesw-resize",
  nw: "top-0 left-0 size-3.5 cursor-nwse-resize",
  se: "bottom-0 right-0 size-4 cursor-nwse-resize",
  sw: "bottom-0 left-0 size-4 cursor-nesw-resize",
};
const DIR_LABEL: Record<ResizeDir, string> = {
  n: "top",
  s: "bottom",
  e: "right",
  w: "left",
  ne: "top right",
  nw: "top left",
  se: "bottom right",
  sw: "bottom left",
};
// Only the expanded floating window resizes; the collapsed bar only moves.
const visibleDirs = computed<ResizeDir[]>(() => (expanded.value ? [...RESIZE_DIRS] : []));
</script>

<template>
  <DefineMoveHandle>
    <Tooltip>
      <TooltipTrigger as-child>
        <Button
          variant="ghost"
          size="icon-sm"
          class="flex-none cursor-grab touch-none active:cursor-grabbing"
          data-move-handle
          aria-label="Move chat"
          title="Drag to move. Arrow keys move; Shift moves further."
          @keydown="moveByKey"
        >
          <GripVertical />
        </Button>
      </TooltipTrigger>
      <TooltipContent>Move chat</TooltipContent>
    </Tooltip>
  </DefineMoveHandle>
  <div
    v-if="snapTarget"
    aria-hidden="true"
    :class="cn('pointer-events-none fixed inset-y-0 z-40 border-primary/40 bg-primary/10', snapTarget === 'left' ? 'left-0 border-r-2' : 'right-0 border-l-2')"
    :style="{ width: `${pinW}px` }"
  />
  <div
    :class="cn(
      'pointer-events-none fixed z-40 transition-[left,top,bottom,width,height] duration-200 ease-out motion-reduce:transition-none',
      (dragging || resizing) && 'transition-none',
      !desktop && (expanded ? 'inset-x-0 bottom-4 flex justify-center px-3 max-md:bottom-2' : 'hidden'),
      // Docked, minimising hides the dock, and on a phone the closed composer
      // would sit over the page's last rows. The topbar button and Ctrl+/ bring
      // it back. It stays mounted so the session and a turn in flight survive.
      !expanded && (desktop ? mode !== 'float' : true) && 'hidden',
    )"
    :style="wrapStyle"
  >
    <aside
      ref="dock"
      aria-label="Chat with Archie"
      :class="cn(
        'touch-hit pointer-events-auto relative flex flex-col border-border-strong bg-popover shadow-[var(--shadow-md)]',
        desktop ? cn('w-full', pinned || expanded ? 'h-full' : '', pinned ? (mode === 'left' ? 'border-r' : 'border-l') : 'rounded-lg border') : 'w-full max-w-xl rounded-lg border',
        dragging && 'z-50 opacity-90',
      )"
    >
      <template v-if="desktop && !pinned">
        <div
          v-for="dir in visibleDirs"
          :key="dir"
          role="separator"
          tabindex="0"
          aria-label="Resize chat"
          :title="`Resize from the ${DIR_LABEL[dir]} edge. Arrow keys resize; Shift changes faster.`"
          :aria-orientation="handleOrientation(dir)"
          :aria-valuenow="handleValue(dir, winRect)"
          :aria-valuemin="dir === 'n' || dir === 's' ? MIN_H : MIN_W"
          :aria-valuemax="dir === 'n' || dir === 's' ? vh : vw"
          :data-resize="dir"
          :class="cn('absolute z-10 touch-none hover:bg-primary/30 focus-visible:bg-primary/50', HANDLE_CLASS[dir])"
          @keydown="resizeByKey(dir, $event)"
        />
      </template>
      <div
        v-if="desktop && pinned"
        role="separator"
        aria-orientation="vertical"
        aria-label="Resize chat"
        tabindex="0"
        :aria-valuenow="pinW"
        :aria-valuemin="MIN_W"
        :aria-valuemax="pinMax"
        data-resize="pin"
        class="absolute inset-y-0 z-10 w-1.5 cursor-col-resize touch-none hover:bg-primary/30 focus-visible:bg-primary/50"
        :class="mode === 'left' ? '-right-0.5' : '-left-0.5'"
        @keydown="resizePinByKey"
      />
      <div
        v-if="expanded"
        ref="header"
        :class="cn('touch-none', desktop && 'cursor-grab select-none active:cursor-grabbing')"
        @dblclick="togglePin"
      >
      <ChatBar>
        <template v-if="desktop" #start><MoveHandle /></template>
        <template v-if="desktop" #actions>
          <DropdownMenu v-model:open="positionOpen">
            <!-- No Tooltip around the trigger: nested in TooltipTrigger the menu
                 loses its anchor and opens off-screen, as MoreMenu found. -->
            <DropdownMenuTrigger as-child>
              <Button variant="ghost" size="icon-sm" class="flex-none" aria-label="Chat position" title="Position">
                <component :is="MODES.find((m) => m.mode === mode)?.icon ?? PictureInPicture2" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" class="min-w-36">
              <DropdownMenuRadioGroup :model-value="mode" @update:model-value="setMode($event as DockMode)">
                <DropdownMenuRadioItem v-for="m in MODES" :key="m.mode" :value="m.mode">
                  <component :is="m.icon" />{{ m.label }}
                </DropdownMenuRadioItem>
              </DropdownMenuRadioGroup>
            </DropdownMenuContent>
          </DropdownMenu>
        </template>
        <template #end>
          <Tooltip>
            <TooltipTrigger as-child>
              <Button
                variant="ghost"
                size="icon-sm"
                class="flex-none"
                aria-label="Hide conversation"
                @click="expanded = false"
              >
                <ChevronDown />
              </Button>
            </TooltipTrigger>
            <TooltipContent>Hide conversation</TooltipContent>
          </Tooltip>
        </template>
      </ChatBar>
      </div>
      <div
        v-if="expanded"
        :class="cn('flex min-h-0 flex-col', desktop ? 'flex-1' : 'h-[min(28rem,55dvh)]')"
        :style="desktop ? undefined : { height: `min(28rem, ${Math.round(visibleHeight * 0.55)}px)` }"
      >
        <ChatTranscript />
      </div>
      <div ref="bar" class="touch-none" @focusin="onBarFocusIn">
        <ChatComposer :flat="!expanded">
          <template v-if="!expanded && desktop" #start><MoveHandle /></template>
          <template v-if="!expanded" #actions>
            <Tooltip>
              <TooltipTrigger as-child>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  :class="cn(unseenCount && 'w-auto gap-1 px-2')"
                  :aria-label="unseenCount ? `Show conversation, ${unseenCount} new` : 'Show conversation'"
                  @click="expanded = true"
                >
                  <ChevronUp />
                  <Badge v-if="unseenCount" variant="default" aria-hidden="true">{{ unseenCount }}</Badge>
                </Button>
              </TooltipTrigger>
              <TooltipContent>Show conversation</TooltipContent>
            </Tooltip>
          </template>
        </ChatComposer>
      </div>
    </aside>
  </div>
</template>
