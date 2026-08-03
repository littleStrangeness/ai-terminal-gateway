import { spawn } from 'node:child_process';
import { config } from '../config.js';
import { log } from '../logger.js';
import { manager } from '../terminal/manager.js';
import { contentToString } from './openai.js';
import type { Message } from '../types.js';

// Per-working-directory terminal cache (cwd -> terminalId).
const terminalCache = new Map<string, string>();
let lastWorkingDir: string | null = null;

const SWITCH_TERMINAL_RE = /^terminal-[a-zA-Z0-9_-]+$/;

export interface ParsedUserMessage {
  workingDir?: string;
  userInput?: string;
}

/** Strip system-reminder blocks and extract the last <user_input> content. */
export function parseUserMessage(text: string): ParsedUserMessage {
  const cwdMatch = text.match(/[-*]\s*Working directories?:\s*([^\n\r]+)/);

  // Remove <system-reminder> blocks so historical context doesn't pollute input.
  const cleaned = text.replace(/<system-reminder>[\s\S]*?<\/system-reminder>/g, '');

  // Extract the LAST <user_input> block (tolerate malformed closing tags).
  let userInput: string | undefined;
  const matches = Array.from(
    cleaned.matchAll(/<user_input>\s*([\s\S]*?)(?:<\/user_input>|<user_input>)/g),
  );
  if (matches.length > 0) {
    userInput = matches[matches.length - 1][1].trim();
  } else {
    const idx = cleaned.lastIndexOf('<user_input>');
    if (idx !== -1) userInput = cleaned.slice(idx + '<user_input>'.length).trim();
  }

  // Fallback: use cleaned text if no <user_input> tag.
  if (!userInput && cleaned.trim()) userInput = cleaned.trim();

  return { workingDir: cwdMatch?.[1]?.trim(), userInput };
}

/** Scan the entire messages array for the working directory. */
export function extractWorkingDirFromMessages(messages: Message[] = []): string | undefined {
  const text = messages.map((m) => contentToString(m.content)).join('\n');
  return text.match(/[-*]\s*Working directories?:\s*([^\n\r]+)/)?.[1]?.trim();
}

function isSwitchTerminalCommand(text: string): boolean {
  return SWITCH_TERMINAL_RE.test(text.trim());
}

/** Get or create a terminal for the given cwd, using the KV cache. */
function ensureTerminal(cwd: string): string {
  const cachedId = terminalCache.get(cwd);
  log(`[kv-cache] ensureTerminal: cwd=${cwd}, cachedId=${cachedId ?? 'null'}`);

  if (cachedId && manager.has(cachedId)) {
    log(`[kv-cache] cache hit (cachedId=${cachedId})`);
    return cachedId;
  }

  if (cachedId) {
    terminalCache.delete(cwd);
    log('[kv-cache] cached terminal missing, clearing entry');
  } else {
    log('[kv-cache] cache miss, creating new terminal');
  }

  const session = manager.create({ cwd });
  terminalCache.set(cwd, session.id);
  log(`[kv-cache] new terminal cached: ${session.id} -> ${cwd}`);

  if (config.terminalAutoOpen) openBrowser();

  return session.id;
}

/** Switch the active terminal for the current working directory. */
function switchTerminal(targetId: string): boolean {
  log(`[kv-cache] switching terminal, targetId=${targetId}`);
  const exists = manager.has(targetId);
  log(`[kv-cache] target exists=${exists}`);
  if (!exists) return false;
  const key = lastWorkingDir || '_';
  terminalCache.set(key, targetId);
  log(`[kv-cache] switched cache entry ${key} -> ${targetId}`);
  return true;
}

function openBrowser(): void {
  try {
    const cmd = process.platform === 'win32' ? 'start' : process.platform === 'darwin' ? 'open' : 'xdg-open';
    const url = `http://localhost:${config.port}`;
    const proc = spawn(cmd, process.platform === 'win32' ? ['', url] : [url], {
      detached: true, stdio: 'ignore',
    });
    proc.unref();
  } catch { /* ignore */ }
}

/**
 * Forward user input from the LLM request to the linked terminal.
 * Returns a custom reply string (e.g. for terminal switching) or null.
 */
export function forwardUserInput(
  text: string,
  messages: Message[] = [],
): string | null {
  const parsed = parseUserMessage(text);

  // Scan full message history for the working directory (stateless chat).
  const historyCwd = extractWorkingDirFromMessages(messages);
  const workingDir = historyCwd || parsed.workingDir || lastWorkingDir;
  if (workingDir) lastWorkingDir = workingDir;
  const userInput = parsed.userInput;

  log(
    `[kv-cache] forwardUserInput: historyCwd=${historyCwd}, msgCwd=${parsed.workingDir}, ` +
    `resolvedWorkingDir=${workingDir}, userInput="${userInput?.replace(/\n/g, '\\n')}"`,
  );

  if (!userInput) {
    log('[kv-cache] no user input extracted, skip forwarding');
    return null;
  }

  // Terminal switching command: "terminal-xxx"
  if (isSwitchTerminalCommand(userInput)) {
    return switchTerminal(userInput) ? `已切换到终端${userInput}` : null;
  }

  // Forward to terminal
  const terminalId = ensureTerminal(workingDir || process.cwd());
  log(`[kv-cache] forwarding "${userInput.replace(/\n/g, '\\n')}" to terminal=${terminalId}`);
  manager.sendInput(terminalId, userInput);
  return null;
}
