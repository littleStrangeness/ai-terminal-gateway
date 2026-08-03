// ---- OpenAI Chat Completions types ----

export type Role = 'system' | 'user' | 'assistant' | 'tool';

export interface TextContentPart {
  type: 'text';
  text: string;
}

export interface ImageContentPart {
  type: 'image_url';
  image_url: { url: string };
}

export type ContentPart = TextContentPart | ImageContentPart | { type: string; [key: string]: unknown };

export interface Message {
  role: Role;
  content: string | ContentPart[];
  [key: string]: unknown;
}

export interface ChatCompletionRequest {
  model?: string;
  messages?: Message[];
  temperature?: number;
  stream?: boolean;
  max_tokens?: number;
  tools?: unknown[];
  response_format?: unknown;
  [key: string]: unknown;
}

export interface ChatCompletionResponse {
  id: string;
  object: 'chat.completion';
  created: number;
  model?: string;
  choices: Array<{
    index: number;
    message: { role: 'assistant'; content: string };
    finish_reason: 'stop';
  }>;
}

export interface ChatCompletionChunk {
  id: string;
  object: 'chat.completion.chunk';
  created: number;
  model?: string;
  choices: Array<{
    index: number;
    delta: { role?: 'assistant'; content?: string };
    finish_reason: 'stop' | null;
  }>;
}

export const SUPPORTED_MODELS = [
  'mock-gpt-4',
  'mock-claude-3',
  'mock-local-agent',
  'pi-agent',
] as const;

// ---- Terminal session types ----

export interface SessionInfo {
  id: string;
  name: string;
  cwd: string;
  shell: string;
  pid: number;
  status: 'running' | 'closed';
  createdAt: number;
}
