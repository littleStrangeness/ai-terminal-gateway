<script setup lang="ts">
import { ref } from 'vue';
import type { SessionInfo } from '../types';

const props = defineProps<{
  sessions: SessionInfo[];
  activeId: string | null;
}>();

const emit = defineEmits<{
  (e: 'select', id: string): void;
  (e: 'create', cwd: string, shell?: string): void;
  (e: 'close', id: string): void;
  (e: 'refresh'): void;
}>();

const cwd = ref('');
const shell = ref('');
const creating = ref(false);

function onCreate() {
  const path = cwd.value.trim();
  if (!path) return;
  creating.value = true;
  emit('create', path, shell.value.trim() || undefined);
  cwd.value = '';
  shell.value = '';
  creating.value = false;
}

function shortId(id: string): string {
  return id.length > 10 ? id.slice(0, 10) : id;
}
</script>

<template>
  <aside class="flex h-full w-72 flex-col border-r border-border bg-panel">
    <!-- Brand -->
    <div class="flex items-center gap-2 border-b border-border px-4 py-3">
      <span class="text-lg">🤖</span>
      <div class="leading-tight">
        <div class="text-sm font-semibold text-text-main">AI Terminal Gateway</div>
        <div class="text-xs text-text-muted">Mock LLM + Terminal</div>
      </div>
    </div>

    <!-- Create form -->
    <div class="border-b border-border p-3">
      <label class="mb-1 block text-xs font-medium text-text-muted">Working directory</label>
      <input
        v-model="cwd"
        type="text"
        placeholder="/home/user/project"
        class="mb-2 w-full rounded border border-border bg-panel-2 px-2 py-1.5 text-sm text-text-main placeholder-text-muted focus:border-blue-500 focus:outline-none"
        @keyup.enter="onCreate"
      />
      <label class="mb-1 block text-xs font-medium text-text-muted">Shell (optional)</label>
      <input
        v-model="shell"
        type="text"
        placeholder="bash / zsh / sh"
        class="mb-2 w-full rounded border border-border bg-panel-2 px-2 py-1.5 text-sm text-text-main placeholder-text-muted focus:border-blue-500 focus:outline-none"
        @keyup.enter="onCreate"
      />
      <button
        type="button"
        :disabled="creating || !cwd.trim()"
        class="w-full rounded bg-blue-600 px-3 py-1.5 text-sm font-medium text-white transition hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-50"
        @click="onCreate"
      >
        + New Terminal
      </button>
    </div>

    <!-- Session list header -->
    <div class="flex items-center justify-between px-4 py-2">
      <span class="text-xs font-semibold uppercase tracking-wide text-text-muted">
        Sessions ({{ props.sessions.length }})
      </span>
      <button
        type="button"
        title="Refresh"
        class="text-text-muted transition hover:text-text-main"
        @click="emit('refresh')"
      >
        ↻
      </button>
    </div>

    <!-- Session list -->
    <div class="flex-1 overflow-y-auto px-2 pb-2">
      <div
        v-if="props.sessions.length === 0"
        class="px-3 py-6 text-center text-xs text-text-muted"
      >
        No sessions yet.
      </div>
      <ul class="space-y-1">
        <li v-for="s in props.sessions" :key="s.id">
          <div
            class="group flex cursor-pointer items-center gap-2 rounded px-2 py-2 text-sm transition"
            :class="[
              props.activeId === s.id
                ? 'bg-blue-600/20 text-text-main ring-1 ring-blue-500/50'
                : 'text-text-muted hover:bg-panel-2 hover:text-text-main',
            ]"
            @click="emit('select', s.id)"
          >
            <span
              class="inline-block h-2 w-2 shrink-0 rounded-full"
              :class="s.status === 'running' ? 'bg-green-500' : 'bg-red-500'"
              :title="s.status"
            ></span>
            <div class="min-w-0 flex-1">
              <div class="truncate font-mono text-xs">{{ shortId(s.id) }}</div>
              <div class="truncate text-[10px] text-text-muted">{{ s.cwd }}</div>
            </div>
            <button
              type="button"
              title="Close session"
              class="opacity-0 transition group-hover:opacity-100 hover:text-red-400"
              @click.stop="emit('close', s.id)"
            >
              ×
            </button>
          </div>
        </li>
      </ul>
    </div>
  </aside>
</template>
