<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue';
import Sidebar from './components/Sidebar.vue';
import TerminalView from './components/TerminalView.vue';
import { useTerminalApi } from './composables/useTerminalApi';
import type { SessionInfo } from './types';

const { createSession, listSessions, closeSession } = useTerminalApi();

const sessions = ref<SessionInfo[]>([]);
const activeId = ref<string | null>(null);
const toast = ref<{ kind: 'info' | 'error'; text: string } | null>(null);
let pollTimer: ReturnType<typeof setInterval> | null = null;
let toastTimer: ReturnType<typeof setTimeout> | null = null;

const activeSession = computed<SessionInfo | null>(
  () => sessions.value.find((s) => s.id === activeId.value) ?? null,
);

function showToast(kind: 'info' | 'error', text: string) {
  toast.value = { kind, text };
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (toast.value = null), 3000);
}

async function refresh() {
  try {
    sessions.value = await listSessions();
    // Drop activeId if the session no longer exists.
    if (activeId.value && !sessions.value.some((s) => s.id === activeId.value)) {
      activeId.value = null;
    }
  } catch (err) {
    showToast('error', `Refresh failed: ${String(err)}`);
  }
}

async function onCreate(cwd: string, shell?: string) {
  try {
    const id = await createSession(cwd, shell);
    showToast('info', `Created session ${id.slice(0, 10)}`);
    await refresh();
    activeId.value = id;
  } catch (err) {
    showToast('error', `Create failed: ${String(err)}`);
  }
}

async function onClose(id: string) {
  try {
    await closeSession(id);
    if (activeId.value === id) activeId.value = null;
    await refresh();
  } catch (err) {
    showToast('error', `Close failed: ${String(err)}`);
  }
}

function onSelect(id: string) {
  activeId.value = id;
}

onMounted(() => {
  void refresh();
  pollTimer = setInterval(() => void refresh(), 5000);
});

onUnmounted(() => {
  if (pollTimer) clearInterval(pollTimer);
  if (toastTimer) clearTimeout(toastTimer);
});
</script>

<template>
  <div class="flex h-full w-full overflow-hidden">
    <Sidebar
      :sessions="sessions"
      :active-id="activeId"
      @select="onSelect"
      @create="onCreate"
      @close="onClose"
      @refresh="refresh"
    />
    <TerminalView :session="activeSession" />

    <!-- Toast -->
    <div
      v-if="toast"
      class="fixed bottom-4 right-4 rounded-md px-4 py-2 text-sm shadow-lg"
      :class="toast.kind === 'error' ? 'bg-red-600 text-white' : 'bg-panel-2 text-text-main ring-1 ring-border'"
    >
      {{ toast.text }}
    </div>
  </div>
</template>
