import { config } from '../config.js';
import type {
  ChatCompletionChunk,
  ChatCompletionRequest,
  ChatCompletionResponse,
  Message,
} from '../types.js';

let counter = 0;

function nextId(): string {
  counter += 1;
  return `mock-chatcmpl-${String(counter).padStart(3, '0')}`;
}

/** Parse a raw decoded JSON body into a ChatCompletionRequest. */
export function parseRequest(body: unknown): ChatCompletionRequest | null {
  if (!body || typeof body !== 'object') return null;
  return body as ChatCompletionRequest;
}

/** Normalize a message's `content` field into a plain string. */
export function contentToString(content: unknown): string {
  if (typeof content === 'string') return content;
  if (Array.isArray(content)) {
    return content
      .map((part) =>
        part && typeof part === 'object' && part.type === 'text' && typeof part.text === 'string'
          ? part.text : '',
      )
      .join('');
  }
  return '';
}

/** Extract the last user message from the messages array. */
export function extractUserMessage(messages: Message[] = []): string {
  for (let i = messages.length - 1; i >= 0; i--) {
    const m = messages[i];
    if (m && m.role === 'user') {
      const text = contentToString(m.content);
      if (text) return text;
    }
  }
  return '';
}

/** Build the fixed non-streaming response. */
export function buildMockResponse(model?: string, content?: string): ChatCompletionResponse {
  return {
    id: nextId(),
    object: 'chat.completion',
    created: Math.floor(Date.now() / 1000),
    model,
    choices: [{
      index: 0,
      message: { role: 'assistant', content: content ?? config.defaultReply },
      finish_reason: 'stop',
    }],
  };
}

/** Build the SSE chunk sequence for a streaming response. */
export function buildMockChunks(model?: string, content?: string): ChatCompletionChunk[] {
  const id = nextId();
  const created = Math.floor(Date.now() / 1000);
  const reply = content ?? config.defaultReply;
  const base = { id, object: 'chat.completion.chunk' as const, created, model };
  return [
    { ...base, choices: [{ index: 0, delta: { role: 'assistant', content: '' }, finish_reason: null }] },
    { ...base, choices: [{ index: 0, delta: { content: reply }, finish_reason: null }] },
    { ...base, choices: [{ index: 0, delta: {}, finish_reason: 'stop' }] },
  ];
}
