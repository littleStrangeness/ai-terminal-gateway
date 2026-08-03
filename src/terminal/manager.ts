import type WebSocket from 'ws';
import { TerminalSession } from './session.js';
import type { SessionInfo } from '../types.js';

export interface CreateSessionOptions {
  cwd: string;
  shell?: string;
  name?: string;
}

/** Owns all terminal sessions, keyed by session id. */
export class TerminalManager {
  private readonly sessions = new Map<string, TerminalSession>();

  create(opts: CreateSessionOptions): TerminalSession {
    const id = this.generateId();
    const name = opts.name?.trim() || id;
    const session = new TerminalSession(id, name, opts.cwd, opts.shell);
    this.sessions.set(id, session);
    return session;
  }

  list(): SessionInfo[] {
    return Array.from(this.sessions.values()).map((s) => s.info());
  }

  get(id: string): TerminalSession | undefined {
    return this.sessions.get(id);
  }

  has(id: string): boolean {
    const s = this.sessions.get(id);
    return !!s && !s.isClosed();
  }

  sendInput(id: string, text: string): boolean {
    const s = this.sessions.get(id);
    if (!s) return false;
    s.sendLine(text);
    return true;
  }

  attachStream(id: string, ws: WebSocket): boolean {
    const s = this.sessions.get(id);
    if (!s) return false;
    s.attach(ws);
    return true;
  }

  close(id: string): boolean {
    const s = this.sessions.get(id);
    if (!s) return false;
    s.close();
    this.sessions.delete(id);
    return true;
  }

  reapClosed(): void {
    for (const [id, s] of this.sessions) {
      if (s.isClosed()) this.sessions.delete(id);
    }
  }

  private generateId(): string {
    const hex = Math.random().toString(16).slice(2, 8).padEnd(6, '0');
    return `terminal-${hex}`;
  }
}

export const manager = new TerminalManager();
