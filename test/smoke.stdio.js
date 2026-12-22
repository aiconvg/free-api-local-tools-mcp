#!/usr/bin/env node
// stdio 冒烟：真实拉起 MCP 子进程，走 SDK 的 initialize / tools/list / tools/call。
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';

const transport = new StdioClientTransport({
  command: process.execPath,
  args: ['src/index.js'],
  cwd: new URL('..', import.meta.url).pathname,
  env: { ...process.env, MCP_TRANSPORT: 'stdio', LOG_LEVEL: 'error' },
  stderr: 'pipe',
});

const client = new Client({ name: 'local-tools-stdio-smoke', version: '0.0.1' });
let failed = 0;
const check = (name, ok, detail = '') => {
  process.stdout.write(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}\n`);
  if (!ok) failed += 1;
};

try {
  await client.connect(transport);
  const listed = await client.listTools();
  const tools = listed.tools || [];
  check('tools/list 返回 22 个工具', tools.length === 22, `got ${tools.length}`);
  check('tools/list 工具名唯一', new Set(tools.map((t) => t.name)).size === tools.length);
  check('所有工具 schema 与注解齐全', tools.every((t) => t.inputSchema?.type === 'object'
    && t.outputSchema?.type === 'object'
    && t.annotations?.readOnlyHint === true
    && t.annotations?.destructiveHint === false
    && t.annotations?.openWorldHint === false));
  check('所有 schema 带 description', tools.every((t) => typeof t.description === 'string' && t.description.length > 10));

  const stats = await client.callTool({ name: 'analyze_text', arguments: { text: '你好 world\n第二行' } });
  const statsText = stats.content?.[0]?.text || '';
  check('analyze_text 正常调用返回纯 JSON', !stats.isError && statsText.trim().startsWith('{')
    && JSON.parse(statsText).cjk === 5
    && stats.structuredContent?.cjk === 5, statsText.split('\n')[0]);

  const cleaned = await client.callTool({ name: 'clean_text', arguments: { text: ' b \na\n a \n', trimLines: true, removeEmpty: true, dedupe: true } });
  const cleanedJson = JSON.parse(cleaned.content?.[0]?.text || '{}');
  check('clean_text 正常调用', !cleaned.isError && cleanedJson.text === 'b\na', JSON.stringify(cleanedJson.text));

  const qr = await client.callTool({ name: 'generate_qr', arguments: { text: 'stdio-smoke', format: 'svg' } });
  const qrJson = JSON.parse(qr.content?.[0]?.text || '{}');
  check('generate_qr 返回 SVG', !qr.isError && qrJson.svg?.startsWith('<svg '));

  const hash = await client.callTool({ name: 'hash_text', arguments: { text: 'hello' } });
  const hashJson = JSON.parse(hash.content?.[0]?.text || '{}');
  check('hash_text 返回已知 MD5/SHA256', !hash.isError
    && hashJson.md5 === '5d41402abc4b2a76b9719d911017c592'
    && hashJson.sha256 === '2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824');

  const badArgs = await client.callTool({ name: 'convert_data', arguments: { input: '{}' } });
  check('缺参数返回 [INVALID_PARAM]', badArgs.isError === true
    && (badArgs.content?.[0]?.text || '').includes('[INVALID_PARAM]')
    && (badArgs.content?.[0]?.text || '').includes('from'), badArgs.content?.[0]?.text);

  const badInput = await client.callTool({ name: 'decode_jwt', arguments: { token: 'a.b' } });
  check('业务输入错误返回 [INVALID_PARAM]', badInput.isError === true
    && (badInput.content?.[0]?.text || '').includes('[INVALID_PARAM]')
    && (badInput.content?.[0]?.text || '').includes('三段式'), badInput.content?.[0]?.text);

  const unknown = await client.callTool({ name: 'no_such_tool', arguments: {} });
  check('未知工具返回 [INVALID_PARAM]', unknown.isError === true
    && (unknown.content?.[0]?.text || '').includes('未知工具'));
} finally {
  await client.close().catch(() => {});
}
process.exit(failed ? 1 : 0);
