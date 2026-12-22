// 计算器工具（对应页面：计算器：科学表达式 / 单位换算 / 程序员计算）
import { z } from 'zod';
import {
  PROGRAMMER_OPS,
  UNIT_CATEGORIES,
  configureDegreeMath,
  convertUnit,
  evaluateCalcExpression,
  formatNumberShort,
  getUnitCategory,
  normalizeCalcExpression,
  programmerBinary,
  programmerConvert,
} from '../lib/p1ToolsUtils.js';

let enginesPromise = null;

function getEngines() {
  if (!enginesPromise) {
    enginesPromise = import('mathjs/number').then((m) => {
      const rad = m.create(m.all, {});
      const deg = configureDegreeMath(m.create(m.all, {}));
      return { rad, deg };
    }).catch((err) => {
      enginesPromise = null;
      throw err;
    });
  }
  return enginesPromise;
}

const RADIX_SCHEMA = { type: 'integer', enum: [2, 8, 10, 16], description: '进制：2 / 8 / 10 / 16' };
const radixZod = z.union([z.literal(2), z.literal(8), z.literal(10), z.literal(16)]);
const PROGRAMMER_OPS_VALUES = PROGRAMMER_OPS.map(([value]) => value);
const UNIT_CATEGORY_VALUES = UNIT_CATEGORIES.map((c) => c.id);

export const calculateExpressionTool = {
  name: 'calculate_expression',
  title: '科学计算器（表达式求值）',
  description: '纯本地计算数学表达式，基于 mathjs：支持四则运算、幂、开方、三角函数、阶乘、百分比、π 等；支持中文符号（×÷−√π）。可选弧度/角度模式。',
  inputSchema: {
    type: 'object',
    properties: {
      expression: { type: 'string', minLength: 1, maxLength: 500, description: '数学表达式，如 2+3*4、sqrt(2)、sin(30)、50%' },
      angleMode: { type: 'string', enum: ['rad', 'deg'], default: 'rad', description: '三角函数角度模式：弧度 rad / 角度 deg' },
    },
    required: ['expression'],
  },
  outputSchema: {
    type: 'object',
    additionalProperties: true,
    properties: {
      expression: { type: 'string' },
      normalized: { type: 'string' },
      angleMode: { type: 'string' },
      result: { type: 'string' },
    },
  },
  zodSchema: z.object({
    expression: z.string().min(1).max(500),
    angleMode: z.enum(['rad', 'deg']).optional(),
  }),
  async handler(args) {
    const angleMode = args.angleMode ?? 'rad';
    const engines = await getEngines();
    const result = evaluateCalcExpression(engines.rad, engines.deg, args.expression, angleMode);
    return {
      expression: args.expression,
      normalized: normalizeCalcExpression(args.expression),
      angleMode,
      result,
    };
  },
};

export const convertUnitTool = {
  name: 'convert_unit',
  title: '常用单位换算',
  description: '纯本地常用单位换算，覆盖长度、重量、面积、体积、温度、数据、时间、速度 8 类（含米/千米、斤/克、亩、摄氏度/华氏度、MiB/字节等）。传未知单位时返回该类别可用单位列表。',
  inputSchema: {
    type: 'object',
    properties: {
      category: { type: 'string', enum: UNIT_CATEGORY_VALUES, description: '单位类别：length / weight / area / volume / temperature / data / time / speed' },
      value: { type: 'number', description: '待换算数值' },
      from: { type: 'string', minLength: 1, maxLength: 32, description: '源单位 id，如 m / km / kg / jin / c / f / mib / b' },
      to: { type: 'string', minLength: 1, maxLength: 32, description: '目标单位 id' },
    },
    required: ['category', 'value', 'from', 'to'],
  },
  outputSchema: {
    type: 'object',
    additionalProperties: true,
    properties: {
      category: { type: 'string' },
      categoryLabel: { type: 'string' },
      value: { type: 'number' },
      from: { type: 'string' },
      to: { type: 'string' },
      fromLabel: { type: 'string' },
      toLabel: { type: 'string' },
      result: { type: 'number' },
      formatted: { type: 'string' },
    },
  },
  zodSchema: z.object({
    category: z.enum(UNIT_CATEGORY_VALUES),
    value: z.number(),
    from: z.string().min(1).max(32),
    to: z.string().min(1).max(32),
  }),
  async handler(args) {
    const category = getUnitCategory(args.category);
    const fromUnit = category.units.find((u) => u[0] === args.from);
    const toUnit = category.units.find((u) => u[0] === args.to);
    if (!fromUnit || !toUnit) {
      const available = category.units.map((u) => `${u[0]}(${u[1]})`).join(', ');
      throw new Error(`未知单位；${category.label}类别可用单位：${available}`);
    }
    const result = convertUnit(args.category, args.value, args.from, args.to);
    return {
      category: args.category,
      categoryLabel: category.label,
      value: args.value,
      from: args.from,
      to: args.to,
      fromLabel: fromUnit[1],
      toLabel: toUnit[1],
      result,
      formatted: formatNumberShort(result),
    };
  },
};

export const programmerConvertTool = {
  name: 'programmer_convert',
  title: '程序员计算器：进制转换',
  description: '纯本地把 2/8/10/16 进制整数（支持 0b/0o/0x 前缀、下划线与负号）转换为十/十六/二/八进制；使用 BigInt，最多 128 位数字。',
  inputSchema: {
    type: 'object',
    properties: {
      input: { type: 'string', minLength: 1, maxLength: 256, description: '输入数值，如 255、0xFF、1010、-1010' },
      radix: RADIX_SCHEMA,
    },
    required: ['input', 'radix'],
  },
  outputSchema: {
    type: 'object',
    additionalProperties: true,
    properties: {
      input: { type: 'string' },
      radix: { type: 'integer' },
      dec: { type: 'string' },
      hex: { type: 'string' },
      bin: { type: 'string' },
      oct: { type: 'string' },
    },
  },
  zodSchema: z.object({
    input: z.string().min(1).max(256),
    radix: radixZod,
  }),
  async handler(args) {
    return {
      input: args.input,
      radix: args.radix,
      ...programmerConvert(args.input, args.radix),
    };
  },
};

export const programmerBinaryOpTool = {
  name: 'programmer_binary_op',
  title: '程序员计算器：位运算与算术',
  description: '纯本地对两个 2/8/10/16 进制整数执行 AND/OR/XOR/加减乘除/取余/左移/右移，BigInt 精确计算并返回十/十六/二/八进制结果。',
  inputSchema: {
    type: 'object',
    properties: {
      a: { type: 'string', minLength: 1, maxLength: 256, description: '左操作数' },
      radixA: RADIX_SCHEMA,
      b: { type: 'string', minLength: 1, maxLength: 256, description: '右操作数' },
      radixB: RADIX_SCHEMA,
      op: { type: 'string', enum: PROGRAMMER_OPS_VALUES, description: '运算：and/or/xor/add/sub/mul/div/mod/shl/shr' },
    },
    required: ['a', 'radixA', 'b', 'radixB', 'op'],
  },
  outputSchema: {
    type: 'object',
    additionalProperties: true,
    properties: {
      a: { type: 'string' },
      b: { type: 'string' },
      radixA: { type: 'integer' },
      radixB: { type: 'integer' },
      op: { type: 'string' },
      dec: { type: 'string' },
      hex: { type: 'string' },
      bin: { type: 'string' },
      oct: { type: 'string' },
    },
  },
  zodSchema: z.object({
    a: z.string().min(1).max(256),
    radixA: radixZod,
    b: z.string().min(1).max(256),
    radixB: radixZod,
    op: z.enum(PROGRAMMER_OPS_VALUES),
  }),
  async handler(args) {
    return {
      a: args.a,
      b: args.b,
      radixA: args.radixA,
      radixB: args.radixB,
      op: args.op,
      ...programmerBinary(args.a, args.radixA, args.b, args.radixB, args.op),
    };
  },
};
