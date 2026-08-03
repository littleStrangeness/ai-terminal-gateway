import type { SessionInfo } from '../types';

/** Terminal session REST API composable. */
export function useTerminalApi() {
  async function createSession(cwd: string, shell?: string): Promise<string> {
    const res = await fetch('/api/session/create', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ cwd, shell: shell || undefined }),
    });
    if (!res.ok) throw new Error(`create failed: ${await res.text()}`);
    const data = await res.json() as { id: string };
    return data.id;
  }

  async function listSessions(): Promise<SessionInfo[]> {
    const res = await fetch('/api/session/list');
    return res.ok ? res.json() : [];
  }

  async function closeSession(id: string): Promise<void> {
    await fetch('/api/session/close', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id }),
    });
  }

  return { createSession, listSessions, closeSession };
}
