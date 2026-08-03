import 'dotenv/config';

function parsePort(value: string | undefined, fallback: number): number {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 && n < 65536 ? n : fallback;
}

function parseBool(value: string | undefined, fallback: boolean): boolean {
  if (value === undefined) return fallback;
  return /^(1|true|yes|on)$/i.test(value.trim());
}

export const config = {
  port: parsePort(process.env.PORT, 8000),
  defaultModel: process.env.DEFAULT_MODEL ?? 'mock-gpt-4',
  defaultReply: process.env.DEFAULT_REPLY ?? '',
  defaultShell: process.env.DEFAULT_SHELL ?? '',
  useConpty: parseBool(process.env.USE_CONPTY, false),
  terminalAutoOpen: parseBool(process.env.TERMINAL_AUTO_OPEN, true),
} as const;
