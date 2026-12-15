<script setup lang="ts">
import { LogOut, NotebookText, Palette, UserRound } from "@lucide/vue";

import { useAccountsStore } from "@/accounts/accounts";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

const accounts = useAccountsStore();
</script>

<template>
  <DropdownMenu>
    <DropdownMenuTrigger as-child>
      <button type="button" :aria-label="`Account menu, ${accounts.status?.user?.display_name ?? 'operator'}`" class="rounded-full outline-none focus-visible:ring-[3px] focus-visible:ring-ring">
        <Avatar class="size-8">
          <AvatarFallback>{{ accounts.status?.user?.display_name.slice(0, 1).toUpperCase() }}</AvatarFallback>
        </Avatar>
      </button>
    </DropdownMenuTrigger>
    <DropdownMenuContent align="end" class="min-w-56">
      <DropdownMenuLabel class="truncate">{{ accounts.status?.user?.display_name }}</DropdownMenuLabel>
      <DropdownMenuGroup>
        <DropdownMenuItem as-child><RouterLink to="/account"><UserRound />Your account</RouterLink></DropdownMenuItem>
        <DropdownMenuItem as-child><RouterLink to="/memory"><NotebookText />Memory</RouterLink></DropdownMenuItem>
        <DropdownMenuItem as-child><RouterLink to="/account/appearance"><Palette />Appearance</RouterLink></DropdownMenuItem>
      </DropdownMenuGroup>
      <DropdownMenuSeparator />
      <DropdownMenuItem @select="accounts.signOut"><LogOut />Sign out</DropdownMenuItem>
    </DropdownMenuContent>
  </DropdownMenu>
</template>
