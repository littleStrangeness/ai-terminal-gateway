import { ref, onUnmounted, type Ref } from 'vue';
import type { Terminal } from '@xterm/xterm';
import type { FitAddon } from '@xterm/addon-fit';

// NOTE: xterm + addon-fit are loaded as pre-built UMD globals from CDN (see
// index.html). We intentionally do NOT `import` them as ESM here, because
// Vite/esbuild re-bundling + minifying @xterm/xterm breaks its enum IIFE
// (runtime error "i is not defined" in requestMode when rendering TUIs like
// opencode). Loading the official pre-built bundle avoids the minifier bug.
const TerminalCtor = (window as unknown as {
  Terminal: new (options?: Record<string, unknown>) => Terminal;
}).Terminal;
const FitAddonCtor = (window as unknown as {
  FitAddon: { FitAddon: new () => FitAddon };
}).FitAddon.FitAddon;

/** xterm.js + WebSocket lifecycle composable. */
export function useXterm(containerRef: Ref<HTMLElement | null>) {
  const term = new TerminalCtor({
    cursorBlink: true,
    fontFamily: 'ui-monospace, "SF Mono", Menlo, Consolas, monospace',
    fontSize: 13,
    theme: { background: '#000000' },
  });
  const fitAddon = new FitAddonCtor();
  term.loadAddon(fitAddon);

  const ready = ref(false);
  let opened = false;
  let ws: WebSocket | null = null;
  let resizeTimer: ReturnType<typeof setTimeout> | null = null;
  let observer: ResizeObserver | null = null;

  function ensureOpen() {
    if (opened || !containerRef.value) return;
    term.open(containerRef.value);
    opened = true;

    observer = new ResizeObserver(() => {
      if (!opened) return;
      if (resizeTimer) clearTimeout(resizeTimer);
      resizeTimer = setTimeout(fit, 150);
    });
    observer.observe(containerRef.value);
  }

  function fit() {
    if (!opened) return;
    try { fitAddon.fit(); } catch { /* ignore */ }
    if (ws?.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'resize', cols: term.cols, rows: term.rows }));
    }
  }

  function attach(sessionId: string) {
    disconnect();
    ensureOpen();
    term.reset();
    term.focus();

    const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
    const sock = new WebSocket(`${proto}//${location.host}/session/${sessionId}/stream`);
    ws = sock;
    ready.value = false;

    sock.onopen = () => {
      ready.value = true;
      term.onData((d) => {
        if (ws === sock && ws?.readyState === WebSocket.OPEN) ws.send(d);
      });
      setTimeout(fit, 50);
    };
    sock.onmessage = (ev) => {
      if (ws === sock) term.write(ev.data);
    };
    sock.onclose = () => {
      if (ws === sock) {
        ws = null;
        ready.value = false;
      }
    };
    sock.onerror = () => term.write('\r\n\x1b[31m[websocket error]\x1b[0m\r\n');
  }

  function disconnect() {
    if (ws) { ws.close(); ws = null; }
  }

  onUnmounted(() => {
    disconnect();
    observer?.disconnect();
    term.dispose();
  });

  return { term, attach, disconnect, fit, ready };
}
