<script setup lang="ts">
import { unreachable } from "@/lib/reachability";

/**
 * The one refused-action presentation: a destructive line where the action was
 * taken, with the way back in when the session expired. Like ReadError it stays
 * quiet while Archie is unreachable, because the shell says that once.
 */
defineProps<{ message: string; sessionExpired?: boolean }>();
</script>

<template>
  <p v-if="message && !unreachable" role="alert" class="text-caption text-danger [overflow-wrap:anywhere]">
    {{ message }}<a v-if="sessionExpired" class="underline" href="/?reauth=1"> Sign in again</a>
  </p>
</template>
