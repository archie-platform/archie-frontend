<script setup lang="ts">
definePage({
  name: "not-found",
  meta: {
    nav: false,
  },
});

import PageHeader from "@/base/PageHeader.vue";
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { errors } from "@/copy/errors";
</script>

<template>
  <div>
    <PageHeader :title="errors.base.notFound.title" />
    <Empty>
      <EmptyHeader>
        <EmptyTitle>{{ errors.base.notFound.address }}</EmptyTitle>
        <EmptyDescription><RouterLink to="/">Return to dashboard</RouterLink></EmptyDescription>
      </EmptyHeader>
    </Empty>
  </div>
</template>
