<script setup lang="ts">
import { ref, watch, computed } from 'vue';
import { useXterm } from '../composables/useXterm';
import type { SessionInfo } from '../types';

const props = defineProps<{
  session: SessionInfo | null;
}>();

const containerRef = ref<HTMLElement | null>(null);
const { attach, disconnect, ready } = useXterm(containerRef);

watch(
  () => props.session?.id ?? null,
  (id, oldId) => {
    if (id === oldId) return;
    if (id) attach(id);
    else disconnect();
  },
);

const statusText = computed(() => {
  if (!props.session) return 'No session selected';
  if (!ready.value) return 'Connecting…';
  return `Connected · ${props.session.status}`;
});
</script>

<template>
  <section class="flex h-full flex-1 flex-col bg-bg">
    <!-- Terminal header -->
    <header class="flex items-center justify-between border-b border-border px-4 py-2">
      <div class="flex items-center gap-2 text-sm">
        <span
          class="inline-block h-2 w-2 rounded-full"
          :class="ready ? 'bg-green-500' : 'bg-yellow-500'"
        ></span>
        <span class="font-mono text-text-main">
          {{ session ? session.id : '—' }}
        </span>
        <span class="text-text-muted">·</span>
        <span class="truncate text-xs text-text-muted">
          {{ session ? session.cwd : '' }}
        </span>
      </div>
      <div class="text-xs text-text-muted">{{ statusText }}</div>
    </header>

    <!-- Terminal body -->
    <div class="relative flex-1 overflow-hidden">
      <div
        v-if="!session"
        class="absolute inset-0 flex items-center justify-center text-text-muted"
      >
        <div class="text-center">
          <div class="mb-2 text-4xl">⌘</div>
          <div class="text-sm">Select or create a terminal session</div>
        </div>
      </div>
      <div ref="containerRef" class="h-full w-full p-2"></div>
    </div>
  </section>
</template>
