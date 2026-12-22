// 开发小工具（对应页面：开发小工具 / 表格转换 / 二维码相关编码）
import { z } from 'zod';
import {
  base64ToUtf8,
  base64UrlDecode,
  base64UrlEncode,
  convertData,
  hashText,
  minifyData,
  parseTimestamp,
  testRegex,
  urlDecode,
  urlEncode,
  utf8ToBase64,
  validateData,
} from '../lib/devToolsUtils.js';

const DATA_FORMATS = ['json', 'yaml', 'toml', 'csv', 'xml'];
const MAX_DATA_CHARS = 2_000_000;
const MAX_TEXT_CHARS = 500_000;

export const convertDataTool = {
  name: 'convert_data',
  title: '数据格式转换 / 校验 / 格式化',
  description: '纯本地处理 JSON / YAML / TOML / CSV / XML：不传 to 时只校验并返回摘要；传 to 时转换格式；to 与 from 相同可用于格式化；compact=true 时压缩（YAML/TOML 不支持压缩）。不访问网络、不扣额度。',
  inputSchema: {
    type: 'object',
    properties: {
      input: { type: 'string', maxLength: MAX_DATA_CHARS, description: '待处理文本（最多 200 万字符）' },
      from: { type: 'string', enum: DATA_FORMATS, description: '输入格式' },
      to: { type: 'string', enum: DATA_FORMATS, description: '目标格式；省略时只校验返回摘要' },
      compact: { type: 'boolean', default: false, description: '压缩输出（仅 JSON / XML / CSV；YAML/TOML 不支持压缩）' },
    },
    required: ['input', 'from'],
  },
  outputSchema: {
    type: 'object',
    additionalProperties: true,
    properties: {
      valid: { type: 'boolean' },
      from: { type: 'string' },
      to: { type: ['string', 'null'] },
      summary: { type: 'string' },
      output: { type: ['string', 'null'] },
      chars: { type: 'number' },
    },
  },
  zodSchema: z.object({
    input: z.string().max(MAX_DATA_CHARS),
    from: z.enum(DATA_FORMATS),
    to: z.enum(DATA_FORMATS).optional(),
    compact: z.boolean().optional(),
  }),
  async handler(args) {
    const summary = validateData(args.input, args.from);
    if (!args.to) {
      return { valid: true, from: args.from, to: null, summary, output: null, chars: 0 };
    }
    let output;
    if (args.to === args.from && args.compact) {
      output = minifyData(args.input, args.from);
    } else {
      output = convertData(args.input, args.from, args.to, { compact: !!args.compact });
    }
    return {
      valid: true,
      from: args.from,
      to: args.to,
      summary,
      output,
      chars: output.length,
    };
  },
};

export const base64CodecTool = {
  name: 'base64_codec',
  title: 'Base64 编解码',
  description: '纯本地进行 UTF-8 文本的 Base64 编码/解码，支持标准 Base64 与 Base64URL（无填充）。解码失败会返回明确错误。',
  inputSchema: {
    type: 'object',
    properties: {
      text: { type: 'string', maxLength: MAX_DATA_CHARS, description: '待编码文本或待解码 Base64 字符串' },
      action: { type: 'string', enum: ['encode', 'decode'], description: 'encode 编码 / decode 解码' },
      variant: { type: 'string', enum: ['standard', 'url'], default: 'standard', description: 'standard 标准 Base64 / url Base64URL' },
    },
    required: ['text', 'action'],
  },
  outputSchema: {
    type: 'object',
    additionalProperties: true,
    properties: {
      action: { type: 'string' },
      variant: { type: 'string' },
      output: { type: 'string' },
    },
  },
  zodSchema: z.object({
    text: z.string().max(MAX_DATA_CHARS),
    action: z.enum(['encode', 'decode']),
    variant: z.enum(['standard', 'url']).optional(),
  }),
  async handler(args) {
    const variant = args.variant ?? 'standard';
    let output;
    if (args.action === 'encode') {
      output = variant === 'url' ? base64UrlEncode(args.text) : utf8ToBase64(args.text);
    } else {
      output = variant === 'url' ? base64UrlDecode(args.text) : base64ToUtf8(args.text);
    }
    return { action: args.action, variant, output, chars: output.length };
  },
};

export const urlCodecTool = {
  name: 'url_codec',
  title: 'URL 编解码',
  description: '纯本地对文本进行 encodeURIComponent 编码或解码（用于查询参数/路径片段）。非法 % 转义会返回错误。',
  inputSchema: {
    type: 'object',
    properties: {
      text: { type: 'string', maxLength: MAX_TEXT_CHARS, description: '待编码/解码文本' },
      action: { type: 'string', enum: ['encode', 'decode'], description: 'encode 编码 / decode 解码' },
    },
    required: ['text', 'action'],
  },
  outputSchema: {
    type: 'object',
    additionalProperties: true,
    properties: {
      action: { type: 'string' },
      output: { type: 'string' },
    },
  },
  zodSchema: z.object({
    text: z.string().max(MAX_TEXT_CHARS),
    action: z.enum(['encode', 'decode']),
  }),
  async handler(args) {
    const output = args.action === 'encode' ? urlEncode(args.text) : urlDecode(args.text);
    return { action: args.action, output, chars: output.length };
  },
};

export const timestampConvertTool = {
  name: 'timestamp_convert',
  title: '时间戳与日期时间转换',
  description: '纯本地解析秒/毫秒时间戳或常见日期时间字符串，返回毫秒、秒、ISO、UTC 与本地时间表示。支持 10 位秒级与 13 位毫秒级时间戳自动识别。',
  inputSchema: {
    type: 'object',
    properties: {
      input: { type: ['string', 'number'], description: '秒/毫秒时间戳或可被 Date 解析的日期时间字符串' },
    },
    required: ['input'],
  },
  outputSchema: {
    type: 'object',
    additionalProperties: true,
    properties: {
      input: { type: 'string' },
      ms: { type: 'number' },
      seconds: { type: 'number' },
      iso: { type: 'string' },
      utc: { type: 'string' },
      local: { type: 'string' },
    },
  },
  zodSchema: z.object({
    input: z.union([z.string().min(1).max(100), z.number()]),
  }),
  async handler({ input }) {
    return parseTimestamp(input);
  },
};

export const regexTestTool = {
  name: 'regex_test',
  title: '正则表达式测试',
  description: '纯本地用 JavaScript RegExp 测试正则：支持 flags（g/i/m/s/u/y 等），返回匹配文本、位置、捕获组与命名组；带 g 时最多返回 limit 条。非法正则会返回错误。',
  inputSchema: {
    type: 'object',
    properties: {
      pattern: { type: 'string', maxLength: 1000, description: '正则表达式，不含首尾斜杠' },
      flags: { type: 'string', maxLength: 10, default: '', description: '正则 flags，如 g、i、m、gi' },
      text: { type: 'string', maxLength: MAX_TEXT_CHARS, description: '待测试文本' },
      limit: { type: 'integer', minimum: 1, maximum: 1000, default: 200, description: '带 g 时的最大匹配返回条数' },
    },
    required: ['pattern', 'text'],
  },
  outputSchema: {
    type: 'object',
    additionalProperties: true,
    properties: {
      matches: { type: 'array', items: { type: 'object', additionalProperties: true } },
      count: { type: 'number' },
      truncated: { type: 'boolean' },
    },
  },
  zodSchema: z.object({
    pattern: z.string().min(1).max(1000),
    flags: z.string().max(10).optional(),
    text: z.string().max(MAX_TEXT_CHARS),
    limit: z.number().int().min(1).max(1000).optional(),
  }),
  async handler(args) {
    return testRegex(args.pattern, args.flags ?? '', args.text, args.limit ?? 200);
  },
};

export const hashTextTool = {
  name: 'hash_text',
  title: '计算文本哈希',
  description: '纯本地计算文本的 MD5、SHA-1、SHA-256、SHA-384、SHA-512 哈希（UTF-8 编码）。用于校验、去重或调试，不要用于存储明文密码。',
  inputSchema: {
    type: 'object',
    properties: {
      text: { type: 'string', maxLength: MAX_DATA_CHARS, description: '待计算哈希的文本' },
    },
    required: ['text'],
  },
  outputSchema: {
    type: 'object',
    additionalProperties: true,
    properties: {
      md5: { type: 'string' },
      sha1: { type: 'string' },
      sha256: { type: 'string' },
      sha384: { type: 'string' },
      sha512: { type: 'string' },
    },
  },
  zodSchema: z.object({ text: z.string().max(MAX_DATA_CHARS) }),
  async handler({ text }) {
    return hashText(text);
  },
};
