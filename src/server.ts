import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { WebSocketServer } from 'ws';
import { config } from './config.js';
import { log, logRequest } from './logger.js';
import { manager } from './terminal/manager.js';
import { buildMockChunks, buildMockResponse, extractUserMessage, parseRequest } from './llm/openai.js';
import { forwardUserInput } from './llm/forwarder.js';
import { SUPPORTED_MODELS } from './types.js';
import type { Message } from './types.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const FRONTEND_DIR = path.resolve(__dirname, '..', 'frontend');
const FRONTEND_DIST = path.resolve(FRONTEND_DIR, 'dist');

const app = express();
app.use(express.json({ limit: '50mb' }));

// ---- Serve frontend UI (built dist takes priority; fall back to source root for dev) ----
const staticDir = fs.existsSync(FRONTEND_DIST) ? FRONTEND_DIST : FRONTEND_DIR;
app.use(express.static(staticDir));

// ---- Mock LLM API ----

// GET /v1/models
app.get('/v1/models', (_req, res) => {
  res.json({
    object: 'list',
    data: SUPPORTED_MODELS.map((id) => ({ id, object: 'model', owned_by: 'mock' })),
  });
});

// POST /v1/chat/completions
app.post('/v1/chat/completions', (req, res) => {
  const reqObj = parseRequest(req.body);
  if (!reqObj) {
    res.status(400).json({ error: { message: 'Invalid request body' } });
    return;
  }

  const messages: Message[] = Array.isArray(reqObj.messages) ? reqObj.messages : [];
  const userMessage = extractUserMessage(messages);
  const model = typeof reqObj.model === 'string' ? reqObj.model : undefined;
  const wantsStream = reqObj.stream === true;

  logRequest(userMessage, model);

  // Forward user input to the linked terminal (in-process, no HTTP).
  const terminalReply = forwardUserInput(userMessage, messages);
  const replyContent = terminalReply ?? undefined;

  if (wantsStream) {
    res.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache',
      Connection: 'keep-alive',
    });
    for (const chunk of buildMockChunks(model, replyContent)) {
      res.write(`data: ${JSON.stringify(chunk)}\n\n`);
    }
    res.write('data: [DONE]\n\n');
    res.end();
  } else {
    res.json(buildMockResponse(model, replyContent));
  }
});

// ---- Terminal Session API ----

// POST /api/session/create  { cwd, shell?, name? } -> { id }
app.post('/api/session/create', (req, res) => {
  const { cwd, shell, name } = (req.body ?? {}) as { cwd?: string; shell?: string; name?: string };
  if (!cwd || typeof cwd !== 'string' || !cwd.trim()) {
    res.status(400).json({ error: { message: 'cwd is required' } });
    return;
  }
  try {
    const session = manager.create({ cwd, shell, name });
    res.json({ id: session.id });
  } catch (err) {
    res.status(500).json({ error: { message: String(err) } });
  }
});

// GET /api/session/list -> SessionInfo[]
app.get('/api/session/list', (_req, res) => {
  res.json(manager.list());
});

// POST /api/session/input  { id, text } -> { ok }
app.post('/api/session/input', (req, res) => {
  const { id, text } = (req.body ?? {}) as { id?: string; text?: string };
  if (!id || typeof id !== 'string') {
    res.status(400).json({ error: { message: 'id is required' } });
    return;
  }
  if (typeof text !== 'string') {
    res.status(400).json({ error: { message: 'text is required' } });
    return;
  }
  if (!manager.sendInput(id, text)) {
    res.status(404).json({ error: { message: `session not found: ${id}` } });
    return;
  }
  res.json({ ok: true });
});

// POST /api/session/close  { id } -> { ok }
app.post('/api/session/close', (req, res) => {
  const { id } = (req.body ?? {}) as { id?: string };
  if (!id || typeof id !== 'string') {
    res.status(400).json({ error: { message: 'id is required' } });
    return;
  }
  if (!manager.close(id)) {
    res.status(404).json({ error: { message: `session not found: ${id}` } });
    return;
  }
  res.json({ ok: true });
});

// ---- SPA fallback: serve index.html for unknown non-API GET routes ----
app.get(/^\/(?!api\/|v1\/|session\/).*/, (_req, res) => {
  const indexFile = path.resolve(staticDir, 'index.html');
  if (fs.existsSync(indexFile)) {
    res.sendFile(indexFile);
  } else {
    res.status(404).send('Frontend not built. Run `npm run build:fe`.');
  }
});

// ---- HTTP + WebSocket server ----

const server = http.createServer(app);

// WebSocket: ws://localhost:PORT/session/{id}/stream
const wss = new WebSocketServer({ noServer: true });

server.on('upgrade', (req, socket, head) => {
  const url = new URL(req.url ?? '', `http://${req.headers.host ?? 'localhost'}`);
  const m = /^\/session\/([^/]+)\/stream$/.exec(url.pathname);
  if (!m) {
    socket.destroy();
    return;
  }
  const id = decodeURIComponent(m[1]);
  wss.handleUpgrade(req, socket, head, (ws) => {
    if (!manager.attachStream(id, ws)) {
      ws.send(JSON.stringify({ error: { message: `session not found: ${id}` } }));
      ws.close(1008, 'session not found');
      return;
    }
    wss.emit('connection', ws, req);
  });
});

// Reap closed sessions every 60s.
setInterval(() => manager.reapClosed(), 60_000);

server.listen(config.port, () => {
  log(`AI Terminal Gateway listening on http://localhost:${config.port}`);
  log(`Chat Completions:  http://localhost:${config.port}/v1/chat/completions`);
  log(`Models:            http://localhost:${config.port}/v1/models`);
  log(`Terminal UI:       http://localhost:${config.port}`);
  log(`Terminal API:      /api/session/{create,list,input,close}`);
  log(`WebSocket Stream:  ws://localhost:${config.port}/session/{id}/stream`);
  log(`Default reply:     "${config.defaultReply}"`);
  log(`Supported models:  ${SUPPORTED_MODELS.join(', ')}`);
});
