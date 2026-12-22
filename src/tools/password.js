// 密码工具（对应页面：密码生成 / 强度检测）
import { z } from 'zod';
import {
  estimatePasswordEntropy,
  generatePassword,
  passwordPoolSize,
  passwordScoreLabel,
} from '../lib/p1ToolsUtils.js';
import { ZxcvbnFactory } from '@zxcvbn-ts/core';
import { adjacencyGraphs, dictionary as commonDictionary } from '@zxcvbn-ts/language-common';
import { dictionary as zhDictionary, translations as zhTranslations } from '@zxcvbn-ts/language-zh';

let zxcvbn = null;
function getZxcvbn() {
  if (!zxcvbn) {
    zxcvbn = new ZxcvbnFactory({
      translations: zhTranslations,
      graphs: adjacencyGraphs,
      dictionary: { ...commonDictionary, ...zhDictionary },
    });
  }
  return zxcvbn;
}

const CRACK_TIME_KEYS = [
  'onlineThrottlingXPerHour',
  'onlineNoThrottlingXPerSecond',
  'offlineSlowHashingXPerSecond',
  'offlineFastHashingXPerSecond',
];

export const generatePasswordTool = {
  name: 'generate_password',
  title: '生成安全随机密码',
  description: '使用 Web Crypto 安全随机数在本地生成密码，可选长度 4–256、大小写/数字/符号字符集与排除易混字符（0Oo1lI 等）。不存储、不上传、不扣额度。',
  inputSchema: {
    type: 'object',
    properties: {
      length: { type: 'integer', minimum: 4, maximum: 256, default: 20, description: '密码长度 4–256，默认 20' },
      lowercase: { type: 'boolean', default: true, description: '包含小写字母' },
      uppercase: { type: 'boolean', default: true, description: '包含大写字母' },
      digits: { type: 'boolean', default: true, description: '包含数字' },
      symbols: { type: 'boolean', default: true, description: '包含符号' },
      excludeAmbiguous: { type: 'boolean', default: false, description: '排除易混字符 0Oo1lI|`\'",;:.' },
    },
  },
  outputSchema: {
    type: 'object',
    additionalProperties: true,
    properties: {
      password: { type: 'string' },
      length: { type: 'number' },
      poolSize: { type: 'number' },
      entropyBits: { type: 'number' },
      options: { type: 'object', additionalProperties: true },
    },
  },
  // 每次生成结果不同，标注非幂等
  idempotentHint: false,
  zodSchema: z.object({
    length: z.number().int().min(4).max(256).optional(),
    lowercase: z.boolean().optional(),
    uppercase: z.boolean().optional(),
    digits: z.boolean().optional(),
    symbols: z.boolean().optional(),
    excludeAmbiguous: z.boolean().optional(),
  }),
  async handler(args) {
    const options = {
      length: args.length ?? 20,
      lowercase: args.lowercase ?? true,
      uppercase: args.uppercase ?? true,
      digits: args.digits ?? true,
      symbols: args.symbols ?? true,
      excludeAmbiguous: args.excludeAmbiguous ?? false,
    };
    const password = generatePassword(options);
    const poolSize = passwordPoolSize(options);
    return {
      password,
      length: Array.from(password).length,
      poolSize,
      entropyBits: estimatePasswordEntropy(Array.from(password).length, poolSize),
      options,
    };
  },
};

export const checkPasswordStrengthTool = {
  name: 'check_password_strength',
  title: '检测密码强度',
  description: '纯本地使用 zxcvbn-ts 与中英文常见词词典评估密码强度：返回 0–4 评分、中文等级、警告、改进建议与四类破解耗时估算。密码不回显、不存储、不上传。',
  inputSchema: {
    type: 'object',
    properties: {
      password: { type: 'string', minLength: 1, maxLength: 1024, description: '待检测密码（最长 1024 字符）' },
    },
    required: ['password'],
  },
  outputSchema: {
    type: 'object',
    additionalProperties: true,
    properties: {
      score: { type: 'number' },
      label: { type: 'string' },
      warning: { type: 'string' },
      suggestions: { type: 'array', items: { type: 'string' } },
      crackTimes: { type: 'object', additionalProperties: true },
      guesses: { type: 'number' },
      guessesLog10: { type: 'number' },
      passwordLength: { type: 'number' },
    },
  },
  zodSchema: z.object({
    password: z.string().min(1).max(1024),
  }),
  async handler({ password }) {
    const result = getZxcvbn().check(password);
    const score = Math.max(0, Math.min(4, Number(result.score) || 0));
    const crackTimes = {};
    for (const key of CRACK_TIME_KEYS) {
      crackTimes[key] = result.crackTimes?.[key]?.display ?? '—';
    }
    return {
      score,
      label: passwordScoreLabel(score),
      warning: result.feedback?.warning || '',
      suggestions: Array.isArray(result.feedback?.suggestions) ? result.feedback.suggestions : [],
      crackTimes,
      guesses: Number(result.guesses) || 0,
      guessesLog10: Number(result.guessesLog10) || 0,
      passwordLength: Array.from(password).length,
    };
  },
};
