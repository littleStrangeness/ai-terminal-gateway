import { spawn, type IPty } from 'node-pty';
import { config } from '../config.js';

/** Detect a sensible default shell for the current platform. */
export function detectShell(): string {
  const override = config.defaultShell.trim();
  if (override) return override;
  return process.platform === 'win32' ? 'powershell.exe' : 'bash';
}

export interface CreatePtyOptions {
  cwd: string;
  shell?: string;
  cols?: number;
  rows?: number;
}

function spawnOnce(opts: CreatePtyOptions, useConpty: boolean): IPty {
  const shell = opts.shell?.trim() || detectShell();
  const cwd = opts.cwd?.trim() || process.cwd();
  const args: string[] = [];
  if (process.platform === 'win32' && /powershell|pwsh/i.test(shell)) {
    args.push('-NoLogo');
  }
  return spawn(shell, args, {
    name: 'xterm-color',
    cols: opts.cols ?? 80,
    rows: opts.rows ?? 24,
    cwd,
    env: process.env as Record<string, string>,
    useConpty: process.platform === 'win32' ? useConpty : undefined,
  } as Record<string, unknown>);
}

/**
 * Create a real PTY-backed shell process.
 * On Windows, falls back from ConPTY to winpty if ConPTY fails.
 */
export function createPty(opts: CreatePtyOptions): IPty {
  if (process.platform !== 'win32') return spawnOnce(opts, false);
  try {
    return spawnOnce(opts, config.useConpty);
  } catch (err) {
    if (config.useConpty && /conpty/i.test(String(err))) {
      console.warn('[pty] ConPTY failed, falling back to winpty:', String(err));
      return spawnOnce(opts, false);
    }
    throw err;
  }
}
