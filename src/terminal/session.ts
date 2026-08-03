import type { IPty } from 'node-pty';
import type WebSocket from 'ws';
import { createPty } from './pty.js';
import type { SessionInfo } from '../types.js';

const MAX_SCROLLBACK = 64 * 1024;

/**
 * A single terminal session backed by a real PTY.
 *
 * - Captures output into a scrollback buffer for newly-attached clients.
 * - Broadcasts new output to every attached WebSocket client.
 * - Accepts input via `sendLine()` (HTTP API) or directly from a WebSocket.
 */
export class TerminalSession {
  readonly id: string;
  readonly name: string;
  readonly cwd: string;
  readonly shell: string;
  readonly createdAt: number;
  readonly pid: number;

  private pty: IPty;
  private status: 'running' | 'closed' = 'running';
  private scrollback = '';
  private readonly clients = new Set<WebSocket>();

  constructor(id: string, name: string, cwd: string, shell: string | undefined) {
    this.id = id;
    this.name = name;
    this.cwd = cwd;
    this.shell = shell || '';
    this.createdAt = Date.now();
    this.pty = createPty({ cwd, shell });
    this.pid = this.pty.pid;

    this.pty.onData((data) => {
      this.appendOutput(data);
      this.broadcast(data);
    });

    this.pty.onExit(({ exitCode }) => {
      this.status = 'closed';
      const msg = `\r\n\x1b[90m[process exited with code ${exitCode}]\x1b[0m\r\n`;
      this.appendOutput(msg);
      this.broadcast(msg);
      for (const ws of this.clients) {
        try { ws.close(1000, 'process exited'); } catch { /* ignore */ }
      }
      this.clients.clear();
    });
  }

  info(): SessionInfo {
    return {
      id: this.id, name: this.name, cwd: this.cwd, shell: this.shell,
      pid: this.pid, status: this.status, createdAt: this.createdAt,
    };
  }

  isClosed(): boolean { return this.status === 'closed'; }

  write(text: string): void {
    if (!this.isClosed()) this.pty.write(text);
  }

  sendLine(text: string): void {
    this.write(text + '\r');
  }

  resize(cols: number, rows: number): void {
    if (!this.isClosed()) {
      try { this.pty.resize(Math.max(1, cols), Math.max(1, rows)); } catch { /* ignore */ }
    }
  }

  attach(ws: WebSocket): void {
    this.clients.add(ws);
    if (this.scrollback) ws.send(this.scrollback);

    ws.on('message', (raw) => {
      const text = raw.toString('utf8');
      // JSON messages (resize) vs raw PTY input
      if (text.startsWith('{')) {
        try {
          const msg = JSON.parse(text) as { type?: string; cols?: number; rows?: number };
          if (msg.type === 'resize') {
            this.resize(Number(msg.cols) || 1, Number(msg.rows) || 1);
            return;
          }
        } catch { /* not JSON — treat as raw input */ }
      }
      this.write(text);
    });

    ws.on('close', () => this.clients.delete(ws));
    ws.on('error', () => this.clients.delete(ws));
  }

  close(): void {
    if (this.isClosed()) return;
    try { this.pty.kill(); } catch { /* ignore */ }
    this.status = 'closed';
    for (const ws of this.clients) {
      try { ws.close(1000, 'session closed'); } catch { /* ignore */ }
    }
    this.clients.clear();
  }

  private appendOutput(data: string): void {
    this.scrollback += data;
    if (this.scrollback.length > MAX_SCROLLBACK) {
      this.scrollback = this.scrollback.slice(-MAX_SCROLLBACK);
    }
  }

  private broadcast(data: string): void {
    for (const ws of this.clients) {
      if (ws.readyState === ws.OPEN) {
        try { ws.send(data); } catch { /* ignore */ }
      }
    }
  }
}
