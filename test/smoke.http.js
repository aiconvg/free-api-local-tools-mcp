#!/usr/bin/env node
// HTTP 冒烟：真实拉起 Streamable HTTP 服务，走 MCP 客户端 + 端点行为检查。
import { spawn } from 'node:child_process';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';

const port = 18421 + Math.floor(Math.random() * 2000);
const base = `http://127.0.0.1:${port}`;
const child = spawn(process.execPath, ['src/index.js'], {
  cwd: new URL('..', import.meta.url).pathname,
  env: { ...process.env, MCP_TRANSPORT: 'http', MCP_HTTP_PORT: String(port), LOG_LEVEL: 'error' },
  stdio: ['ignore', 'ignore', 'pipe'],
});
let stderr = '';
child.stderr.on('data', (chunk) => { stderr += chunk.toString(); });

let failed = 0;
const check = (name, ok, detail = '') => {
  process.stdout.write(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}\n`);
  if (!ok) failed += 1;
};

async function waitReady() {
  for (let i = 0; i < 60; i++) {
    try {
      const res = await fetch(`${base}/healthz`, { signal: AbortSignal.timeout(1000) });
      if (res.ok) return await res.json();
    } catch { /* retry */ }
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error(`HTTP 服务未就绪：${stderr.slice(-500)}`);
}

let client = null;
try {
  const health = await waitReady();
  check('GET /healthz', health.ok === true && health.transport === 'http' && health.tools === 22,
    JSON.stringify(health));

  const versionRes = await fetch(`${base}/version`);
  const version = await versionRes.json();
  check('GET /version', versionRes.status === 200 && version.name === 'free-api-local-tools' && version.tools === 22);

  client = new Client({ name: 'local-tools-http-smoke', version: '0.0.1' });
  await client.connect(new StreamableHTTPClientTransport(new URL(`${base}/mcp`)));
  const listed = await client.listTools();
  check('POST /mcp initialize + tools/list', listed.tools?.length === 22, `got ${listed.tools?.length}`);

  const res = await client.callTool({ name: 'timestamp_convert', arguments: { input: 1700000000 } });
  const data = JSON.parse(res.content?.[0]?.text || '{}');
  check('POST /mcp tools/call', !res.isError && data.seconds === 1700000000
    && data.iso === '2023-11-14T22:13:20.000Z' && res.structuredContent?.seconds === 1700000000);

  const bad = await client.callTool({ name: 'calculate_expression', arguments: { expression: 'foo(1)' } });
  check('HTTP 工具输入错误返回 [INVALID_PARAM]', bad.isError === true
    && (bad.content?.[0]?.text || '').includes('[INVALID_PARAM]'));

  const getMcp = await fetch(`${base}/mcp`);
  check('GET /mcp → 405 Allow: POST', getMcp.status === 405 && getMcp.headers.get('allow') === 'POST', `status=${getMcp.status}`);
  const sse = await fetch(`${base}/sse`);
  check('GET /sse → 404', sse.status === 404, `status=${sse.status}`);
  const badJson = await fetch(`${base}/mcp`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{bad',
  });
  check('非法 JSON → 400 JSON', badJson.status === 400 && (badJson.headers.get('content-type') || '').includes('application/json'));
} catch (e) {
  check('HTTP 冒烟异常', false, e?.stack || String(e));
} finally {
  if (client) await client.close().catch(() => {});
  child.kill('SIGTERM');
  await new Promise((resolve) => {
    const timer = setTimeout(() => { child.kill('SIGKILL'); resolve(); }, 1500);
    child.once('exit', () => { clearTimeout(timer); resolve(); });
  });
}
process.exit(failed ? 1 : 0);
