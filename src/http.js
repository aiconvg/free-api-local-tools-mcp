// Streamable HTTP 传输：仅 POST /mcp + /healthz + /version。
// 本地纯计算工具：无鉴权、无额度、无外呼；默认只绑定回环 127.0.0.1。
import express from 'express';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { logger } from './logger.js';
import { buildServer, PKG_VERSION, TOOL_COUNT } from './server.js';

const PORT = Number(process.env.MCP_HTTP_PORT || 8421);
const HOST = process.env.MCP_HTTP_HOST || '127.0.0.1';
const ALLOWED_ORIGINS = (process.env.MCP_ALLOWED_ORIGINS || '')
  .split(',').map((s) => s.trim()).filter(Boolean);

function originAllowed(origin) {
  if (ALLOWED_ORIGINS.length === 0) return true;
  if (ALLOWED_ORIGINS.includes(origin)) return true;
  let u;
  try { u = new URL(origin); } catch { return false; }
  const host = u.hostname.toLowerCase();
  const proto = u.protocol.slice(0, -1).toLowerCase();
  return ALLOWED_ORIGINS.some((pattern) => {
    const m = /^(https?):\/\/\*\.([^/]+)$/i.exec(pattern);
    if (!m || m[1].toLowerCase() !== proto) return false;
    const suffix = m[2].toLowerCase();
    return host === suffix || host.endsWith('.' + suffix);
  });
}

export function buildHttpApp() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: process.env.LOCAL_MCP_JSON_LIMIT || '20mb' }));

  app.get('/healthz', (_req, res) => {
    res.json({
      ok: true,
      name: 'free-api-local-tools',
      version: PKG_VERSION,
      transport: 'http',
      tools: TOOL_COUNT,
    });
  });

  app.get('/version', (_req, res) => {
    res.json({ name: 'free-api-local-tools', version: PKG_VERSION, transport: 'http', tools: TOOL_COUNT });
  });

  app.use('/mcp', (req, res, next) => {
    const origin = req.headers.origin;
    if (origin && ALLOWED_ORIGINS.length > 0 && !originAllowed(origin)) {
      return res.status(403).json({ error: 'origin not allowed' });
    }
    next();
  });

  app.post('/mcp', async (req, res) => {
    const server = buildServer();
    const transport = new StreamableHTTPServerTransport({
      sessionIdGenerator: undefined,
      enableJsonResponse: true,
    });
    res.on('close', () => transport.close());
    try {
      await server.connect(transport);
      await transport.handleRequest(req, res, req.body);
    } catch (e) {
      logger.error('http.request_error', { err: String(e?.stack || e) });
      if (!res.headersSent) {
        res.status(500).json({ error: 'internal error' });
      }
    }
  });

  app.all('/mcp', (_req, res) => {
    res.set('Allow', 'POST').status(405)
      .json({ error: 'Method Not Allowed: /mcp 仅支持 POST（Streamable HTTP，JSON 响应）' });
  });

  app.all('/sse', (_req, res) => {
    res.status(404)
      .json({ error: 'Not Found: 本服务不提供 SSE/事件流；请用 POST /mcp（Streamable HTTP）' });
  });

  // JSON 解析错误/体过大返回 JSON，避免默认 HTML 错误页
  app.use((err, _req, res, next) => {
    if (err?.type === 'entity.too.large') {
      return res.status(413).json({ error: 'request body too large' });
    }
    if (err instanceof SyntaxError && err.status === 400) {
      return res.status(400).json({ error: 'invalid JSON body' });
    }
    next(err);
  });

  return app;
}

export async function runHttp() {
  const app = buildHttpApp();
  await new Promise((resolve, reject) => {
    const srv = app.listen(PORT, HOST, () => {
      logger.info('http.started', { host: HOST, port: PORT, version: PKG_VERSION, tools: TOOL_COUNT });
      resolve();
    });
    srv.on('error', reject);
  });
}
