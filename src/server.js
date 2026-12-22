// MCP 协议层：工具注册表、schema 校验、统一错误与注解。
// handler 与 MCP SDK 解耦（都在 src/tools/*.js），协议层只管协议适配。
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from '@modelcontextprotocol/sdk/types.js';
import { logger } from './logger.js';
import { TOOLS, TOOL_COUNT } from './tools/index.js';

export { TOOLS, TOOL_COUNT };

export const PKG_VERSION = JSON.parse(
  readFileSync(fileURLToPath(new URL('../package.json', import.meta.url)), 'utf8'),
).version;

// 纯本地工具：全部只读、无破坏性、无外部世界访问。
// 只有随机密码生成不幂等，其余相同输入得到相同结果。
export const TOOL_ANNOTATIONS = Object.fromEntries(
  TOOLS.map((t) => [t.name, {
    readOnlyHint: true,
    destructiveHint: false,
    idempotentHint: t.idempotentHint !== false,
    openWorldHint: false,
  }]),
);

function toolError(code, message) {
  return {
    isError: true,
    content: [{ type: 'text', text: `[${code}] ${message}` }],
  };
}

export function buildServer() {
  const server = new Server(
    { name: 'free-api-local-tools', version: PKG_VERSION },
    { capabilities: { tools: {} } },
  );

  server.setRequestHandler(ListToolsRequestSchema, async () => ({
    tools: TOOLS.map((t) => ({
      name: t.name,
      title: t.title,
      description: t.description,
      inputSchema: t.inputSchema,
      ...(t.outputSchema ? { outputSchema: t.outputSchema } : {}),
      annotations: TOOL_ANNOTATIONS[t.name],
    })),
  }));

  server.setRequestHandler(CallToolRequestSchema, async (req) => {
    const name = req.params?.name;
    const args = req.params?.arguments || {};
    const tool = TOOLS.find((t) => t.name === name);
    if (!tool) {
      return toolError('INVALID_PARAM', `未知工具: ${name}`);
    }
    const parsed = tool.zodSchema.safeParse(args);
    if (!parsed.success) {
      const issues = parsed.error.issues
        .map((i) => `${i.path.join('.') || '(root)'} ${i.message}`)
        .join('; ');
      return toolError('INVALID_PARAM', `入参校验失败: ${issues}`);
    }
    const started = Date.now();
    try {
      const result = await tool.handler(parsed.data);
      logger.info('tool.call', { tool: name, ms: Date.now() - started, ok: true });
      const out = {
        content: [{ type: 'text', text: JSON.stringify(result, null, 2) }],
      };
      if (tool.outputSchema && result && typeof result === 'object') {
        out.structuredContent = result;
      }
      return out;
    } catch (err) {
      logger.warn('tool.call', {
        tool: name,
        ms: Date.now() - started,
        ok: false,
        error: err?.message || String(err),
      });
      return toolError('INVALID_PARAM', err?.message || String(err));
    }
  });

  return server;
}
