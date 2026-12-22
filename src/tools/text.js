// 文本统计 / 文本清理（对应页面：文本工具 → 字数统计与文本清理）
import { z } from 'zod';
import { analyzeText, cleanText } from '../lib/textToolsUtils.js';

const MAX_TEXT_CHARS = 500_000;

export const analyzeTextTool = {
  name: 'analyze_text',
  title: '统计文本字数与阅读时长',
  description: '纯本地统计文本字符数、不含空白字符数、中文字符、英文/数字词、总行数、非空行、段落数、UTF-8 字节数，以及按中文 300 字/分钟、英文 200 词/分钟估算的阅读时间。不上传文本、不扣额度。',
  inputSchema: {
    type: 'object',
    properties: {
      text: { type: 'string', maxLength: MAX_TEXT_CHARS, description: '待统计文本（最多 50 万字符）' },
    },
    required: ['text'],
  },
  outputSchema: {
    type: 'object',
    additionalProperties: true,
    properties: {
      chars: { type: 'number' },
      charsNoSpaces: { type: 'number' },
      cjk: { type: 'number' },
      latinWords: { type: 'number' },
      words: { type: 'number' },
      lines: { type: 'number' },
      nonEmptyLines: { type: 'number' },
      paragraphs: { type: 'number' },
      bytes: { type: 'number' },
      readingSeconds: { type: 'number' },
      readingMinutes: { type: 'number' },
    },
  },
  zodSchema: z.object({ text: z.string().max(MAX_TEXT_CHARS) }),
  async handler({ text }) {
    return analyzeText(text);
  },
};

export const cleanTextTool = {
  name: 'clean_text',
  title: '清理与整理文本',
  description: '纯本地按选项清理文本：去每行首尾空白、删空行、按行去重、合并连续空白、全角转半角、英文大小写转换、按行排序、删除标点符号。返回清理结果与清理前后统计。不上传文本、不扣额度。',
  inputSchema: {
    type: 'object',
    properties: {
      text: { type: 'string', maxLength: MAX_TEXT_CHARS, description: '待清理文本（最多 50 万字符）' },
      trimLines: { type: 'boolean', default: true, description: '去除每行首尾空白' },
      removeEmpty: { type: 'boolean', default: true, description: '删除空行' },
      dedupe: { type: 'boolean', default: false, description: '按行去重（保留首次出现）' },
      sort: { type: 'string', enum: ['none', 'asc', 'desc', 'length'], default: 'none', description: '按行排序：不排序 / 字典升序 / 字典降序 / 按长度升序' },
      collapseSpaces: { type: 'boolean', default: false, description: '合并每行内连续空格/制表符并去掉行首尾空白' },
      fullwidthToHalfwidth: { type: 'boolean', default: false, description: '全角字符转半角' },
      caseMode: { type: 'string', enum: ['none', 'upper', 'lower'], default: 'none', description: '英文大小写转换' },
      removePunctuation: { type: 'boolean', default: false, description: '删除标点符号与符号字符' },
    },
    required: ['text'],
  },
  outputSchema: {
    type: 'object',
    additionalProperties: true,
    properties: {
      text: { type: 'string' },
      before: { type: 'object', additionalProperties: true },
      after: { type: 'object', additionalProperties: true },
    },
  },
  zodSchema: z.object({
    text: z.string().max(MAX_TEXT_CHARS),
    trimLines: z.boolean().optional(),
    removeEmpty: z.boolean().optional(),
    dedupe: z.boolean().optional(),
    sort: z.enum(['none', 'asc', 'desc', 'length']).optional(),
    collapseSpaces: z.boolean().optional(),
    fullwidthToHalfwidth: z.boolean().optional(),
    caseMode: z.enum(['none', 'upper', 'lower']).optional(),
    removePunctuation: z.boolean().optional(),
  }),
  async handler(args) {
    const opts = {
      trimLines: args.trimLines ?? true,
      removeEmpty: args.removeEmpty ?? true,
      dedupe: args.dedupe ?? false,
      sort: args.sort ?? 'none',
      collapseSpaces: args.collapseSpaces ?? false,
      fullwidthToHalfwidth: args.fullwidthToHalfwidth ?? false,
      caseMode: args.caseMode ?? 'none',
      removePunctuation: args.removePunctuation ?? false,
    };
    const output = cleanText(args.text, opts);
    return {
      text: output,
      before: analyzeText(args.text),
      after: analyzeText(output),
      options: opts,
    };
  },
};
