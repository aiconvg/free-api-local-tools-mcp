#!/usr/bin/env node
// Skill 兜底脚本冒烟：真实执行 local-tools-mcp.mjs（stdio 自动拉起 + HTTP 端点）。
import { spawn, spawnSync } from 'node:child_process';

const ROOT = new URL('..', import.meta.url).pathname;
const SCRIPT = 'skill/free-api-local-tools/scripts/local-tools-mcp.mjs';

let failed = 0;
const check = (name, ok, detail = '') => {
  process.stdout.write(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}\n`);
  if (!ok) failed += 1;
};

const run = (args, env = {}) => spawnSync(process.execPath, [SCRIPT, ...args], {
  cwd: ROOT,
  encoding: 'utf8',
  env: { ...process.env, ...env },
  timeout: 20000,
});

// 1) stdio 自动拉起
const listed = run(['list']);
const lines = listed.stdout.trim().split('\n').filter(Boolean);
check('Skill 脚本 list（stdio）返回 22 个工具', listed.status === 0 && lines.length === 22, `status=${listed.status} lines=${lines.length}`);
check('Skill 脚本 list 含关键工具名', ['analyze_text', 'generate_qr', 'verify_jwt', 'images_to_pdf']
  .every((name) => lines.some((l) => l.startsWith(`${name}\t`))));

const hash = run(['call', 'hash_text', '{"text":"hello"}']);
let hashJson = null;
try { hashJson = JSON.parse(hash.stdout); } catch { /* checked below */ }
check('Skill 脚本 call（stdio）返回结构化 JSON', hash.status === 0
  && hashJson?.md5 === '5d41402abc4b2a76b9719d911017c592', hash.stderr || hash.stdout.slice(0, 120));

const bad = run(['call', 'decode_jwt', '{"token":"a.b"}']);
check('Skill 脚本 call（stdio）错误路径退出码 1', bad.status === 1
  && bad.stderr.includes('[INVALID_PARAM]') && bad.stderr.includes('三段式'), `status=${bad.status} stderr=${bad.stderr.trim()}`);

// 2) HTTP 模式
const port = 19421 + Math.floor(Math.random() * 1000);
const server = spawn(process.execPath, ['src/index.js'], {
  cwd: ROOT,
  env: { ...process.env, MCP_TRANSPORT: 'http', MCP_HTTP_PORT: String(port), LOG_LEVEL: 'error' },
  stdio: ['ignore', 'ignore', 'pipe'],
});
let serverErr = '';
server.stderr.on('data', (chunk) => { serverErr += chunk.toString(); });

async function waitReady() {
  for (let i = 0; i < 60; i++) {
    try {
      const res = await fetch(`http://127.0.0.1:${port}/healthz`, { signal: AbortSignal.timeout(1000) });
      if (res.ok) return true;
    } catch { /* retry */ }
    await new Promise((r) => setTimeout(r, 100));
  }
  return false;
}

try {
  const ready = await waitReady();
  check('HTTP 测试服务就绪', ready, serverErr.slice(-300));
  if (ready) {
    const httpEnv = { LOCAL_TOOLS_MCP_URL: `http://127.0.0.1:${port}/mcp` };
    const httpList = run(['list'], httpEnv);
    check('Skill 脚本 list（HTTP）返回 22 个工具',
      httpList.status === 0 && httpList.stdout.trim().split('\n').filter(Boolean).length === 22,
      httpList.stderr || String(httpList.status));

    const httpCall = run(['call', 'timestamp_convert', '{"input":1700000000}'], httpEnv);
    let ts = null;
    try { ts = JSON.parse(httpCall.stdout); } catch { /* checked below */ }
    check('Skill 脚本 call（HTTP）正常返回', httpCall.status === 0
      && ts?.iso === '2023-11-14T22:13:20.000Z', httpCall.stderr || httpCall.stdout.slice(0, 120));

    const httpBad = run(['call', 'calculate_expression', '{"expression":"foo(1)"}'], httpEnv);
    check('Skill 脚本 call（HTTP）错误路径退出码 1',
      httpBad.status === 1 && httpBad.stderr.includes('[INVALID_PARAM]'), `status=${httpBad.status}`);
  }
} finally {
  server.kill('SIGTERM');
  await new Promise((resolve) => {
    const timer = setTimeout(() => { server.kill('SIGKILL'); resolve(); }, 1500);
    server.once('exit', () => { clearTimeout(timer); resolve(); });
  });
}

process.exit(failed ? 1 : 0);
