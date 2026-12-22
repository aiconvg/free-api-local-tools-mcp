// 轻量日志：统一走 stderr（stdio 传输下 stdout 只能承载 MCP 协议）。
export function log(level, msg, data = undefined) {
  const entry = { ts: new Date().toISOString(), level, msg };
  if (data) entry.data = data;
  process.stderr.write(JSON.stringify(entry) + '\n');
}

export const logger = {
  debug: (msg, data) => {
    if (process.env.LOG_LEVEL === 'debug') log('debug', msg, data);
  },
  info: (msg, data) => log('info', msg, data),
  warn: (msg, data) => log('warn', msg, data),
  error: (msg, data) => log('error', msg, data),
};
