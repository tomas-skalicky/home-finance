<script setup lang="ts">
import type { SessionError } from "../session";

defineProps<{ error: SessionError | null }>();
</script>

<template>
  <p v-if="error" class="error" role="alert">{{ $t(error.key, error.params ?? {}) }}</p>
</template>
