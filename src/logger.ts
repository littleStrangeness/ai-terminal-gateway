const PREFIX = '[gateway]';

export function log(...args: unknown[]): void {
  console.log(PREFIX, ...args);
}

export function logRequest(userMessage: string, model?: string): void {
  const sep = '==============================';
  console.log(sep);
  console.log('New AI Request');
  if (model) console.log(`Model: ${model}`);
  console.log('');
  console.log('User Message:');
  console.log('');
  console.log(userMessage || '(empty)');
  console.log(sep);
}
