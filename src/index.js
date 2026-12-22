#!/usr/bin/env node
// 入口：按 MCP_TRANSPORT 选择 stdio 或 http（默认 stdio）。
// 本服务只跑纯本地工具：无令牌、无额度、无外部请求。
import { runStdio } from './stdio.js';
import { runHttp } from './http.js';

const transport = (process.env.MCP_TRANSPORT || 'stdio').toLowerCase();

if (transport === 'stdio') {
  runStdio().catch((e) => {
    process.stderr.write(`[fatal] ${e?.stack || e}\n`);
    process.exit(1);
  });
} else if (transport === 'http') {
  runHttp().catch((e) => {
    process.stderr.write(`[fatal] ${e?.stack || e}\n`);
    process.exit(1);
  });
} else {
  process.stderr.write(`[fatal] 未知的 MCP_TRANSPORT: ${transport}（支持 stdio | http）\n`);
  process.exit(1);
}
