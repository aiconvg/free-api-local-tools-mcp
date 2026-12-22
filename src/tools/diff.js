// 文本对比（对应页面：文本对比）
import { z } from 'zod';
import { buildUnifiedPatch, computeDiff } from '../lib/diffUtils.js';

const MAX_TEXT_CHARS = 500_000;

export const diffTextTool = {
  name: 'diff_text',
  title: '文本对比与补丁生成',
  description: '纯本地对比两段文本，支持按行/按词/按字符三种粒度，返回差异片段与增删字符/行数统计；可选生成统一 diff 补丁（unified patch）。不上传文本、不扣额度。',
  inputSchema: {
    type: 'object',
    properties: {
      left: { type: 'string', maxLength: MAX_TEXT_CHARS, description: '原文本' },
      right: { type: 'string', maxLength: MAX_TEXT_CHARS, description: '新文本' },
      mode: { type: 'string', enum: ['lines', 'words', 'chars'], default: 'lines', description: '对比粒度：按行 / 按词 / 按字符' },
      includePatch: { type: 'boolean', default: false, description: '是否同时返回 unified patch 文本' },
      leftName: { type: 'string', maxLength: 200, description: '补丁里的原文件名，默认「原文本」' },
      rightName: { type: 'string', maxLength: 200, description: '补丁里的新文件名，默认「新文本」' },
    },
    required: ['left', 'right'],
  },
  outputSchema: {
    type: 'object',
    additionalProperties: true,
    properties: {
      mode: { type: 'string' },
      stats: {
        type: 'object',
        additionalProperties: true,
        properties: {
          addedChars: { type: 'number' },
          removedChars: { type: 'number' },
          addedLines: { type: 'number' },
          removedLines: { type: 'number' },
          addedParts: { type: 'number' },
          removedParts: { type: 'number' },
        },
      },
      parts: { type: 'array', items: { type: 'object', additionalProperties: true } },
      patch: { type: 'string' },
    },
  },
  zodSchema: z.object({
    left: z.string().max(MAX_TEXT_CHARS),
    right: z.string().max(MAX_TEXT_CHARS),
    mode: z.enum(['lines', 'words', 'chars']).optional(),
    includePatch: z.boolean().optional(),
    leftName: z.string().max(200).optional(),
    rightName: z.string().max(200).optional(),
  }),
  async handler(args) {
    const mode = args.mode ?? 'lines';
    const result = computeDiff(args.left, args.right, mode);
    const out = { ...result };
    if (args.includePatch) {
      out.patch = buildUnifiedPatch(
        args.left,
        args.right,
        args.leftName || '原文本',
        args.rightName || '新文本',
      );
    }
    return out;
  },
};
