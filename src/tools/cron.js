// Cron 表达式解析（对应页面：Cron 表达式解析）
import { z } from 'zod';
import { CRON_TIMEZONES, formatLocalDateTime, parseCron } from '../lib/cronUtils.js';

export const parseCronTool = {
  name: 'parse_cron',
  title: '解析 Cron 表达式并计算下次执行时间',
  description: '纯本地解析 5 段（分 时 日 月 周）或 6 段（秒 分 时 日 月 周）Cron 表达式，返回中文描述、字段数与未来执行时间（UTC ISO 与指定时区本地时间）。支持时区与起始时间。',
  inputSchema: {
    type: 'object',
    properties: {
      expression: { type: 'string', maxLength: 200, description: 'Cron 表达式，5 段或 6 段' },
      timezone: { type: 'string', maxLength: 64, default: 'Asia/Shanghai', description: 'IANA 时区，默认 Asia/Shanghai' },
      count: { type: 'integer', minimum: 1, maximum: 20, default: 5, description: '返回未来执行次数 1–20' },
      from: { type: 'string', maxLength: 100, description: '可选起始时间（ISO/日期字符串），默认当前时间' },
    },
    required: ['expression'],
  },
  outputSchema: {
    type: 'object',
    additionalProperties: true,
    properties: {
      expression: { type: 'string' },
      description: { type: 'string' },
      timezone: { type: 'string' },
      fields: { type: 'number' },
      next: { type: 'array', items: { type: 'string' } },
      nextLocal: { type: 'array', items: { type: 'string' } },
    },
  },
  zodSchema: z.object({
    expression: z.string().min(1).max(200),
    timezone: z.string().max(64).optional(),
    count: z.number().int().min(1).max(20).optional(),
    from: z.string().max(100).optional(),
  }),
  async handler(args) {
    const timezone = args.timezone ?? 'Asia/Shanghai';
    const fromDate = args.from ? new Date(args.from) : new Date();
    if (args.from && Number.isNaN(fromDate.getTime())) {
      throw new Error('from 不是有效的日期时间字符串');
    }
    const result = parseCron(args.expression, {
      timezone,
      count: args.count ?? 5,
      from: fromDate,
    });
    return {
      expression: result.expression,
      description: result.description,
      timezone: result.timezone,
      fields: result.fields,
      next: result.next.map((d) => d.toISOString()),
      nextLocal: result.next.map((d) => formatLocalDateTime(d, timezone)),
      supportedTimezones: CRON_TIMEZONES.map((x) => x.value),
    };
  },
};
