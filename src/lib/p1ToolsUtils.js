// P1 纯前端小工具公共工具函数（计算器 / 密码 / 汉字笔顺），无 DOM 依赖，便于单测。

export function formatNumberShort(value, precision = 12) {
  if (typeof value !== 'number' || Number.isNaN(value)) return 'NaN'
  if (!Number.isFinite(value)) return value > 0 ? '∞' : '-∞'
  if (Object.is(value, -0) || value === 0) return '0'
  const abs = Math.abs(value)
  if (Number.isInteger(value) && abs < 1e15) return String(value)
  if (abs >= 1e15 || abs < 1e-9) {
    return value.toExponential(Math.min(10, Math.max(0, precision - 2))).replace(/\.?0+e/, 'e')
  }
  return Number(value.toPrecision(precision)).toString()
}

export function formatBytes(bytes) {
  const n = Number(bytes)
  if (!Number.isFinite(n) || n < 0) return '—'
  if (n < 1024) return `${Math.round(n)} B`
  const units = ['KB', 'MB', 'GB', 'TB']
  let value = n / 1024
  let i = 0
  while (value >= 1024 && i < units.length - 1) {
    value /= 1024
    i += 1
  }
  return `${value >= 100 ? value.toFixed(0) : value >= 10 ? value.toFixed(1) : value.toFixed(2)} ${units[i]}`
}

// ---------- 计算器 ----------
export function normalizeCalcExpression(expression) {
  return String(expression ?? '')
    .replace(/[×✕]/g, '*')
    .replace(/÷/g, '/')
    .replace(/[−–—]/g, '-')
    .replace(/（/g, '(')
    .replace(/）/g, ')')
    .replace(/，/g, ',')
    .replace(/π/g, 'pi')
    .replace(/√/g, 'sqrt')
}

export function configureDegreeMath(math) {
  const D = Math.PI / 180
  math.import({
    sin: (x) => Math.sin(Number(x) * D),
    cos: (x) => Math.cos(Number(x) * D),
    tan: (x) => Math.tan(Number(x) * D),
    asin: (x) => Math.asin(Number(x)) / D,
    acos: (x) => Math.acos(Number(x)) / D,
    atan: (x) => Math.atan(Number(x)) / D,
    atan2: (y, x) => Math.atan2(Number(y), Number(x)) / D,
  }, { override: true })
  return math
}

export function evaluateCalcExpression(mathRad, mathDeg, expression, angleMode = 'rad') {
  const source = normalizeCalcExpression(expression).trim()
  if (!source) throw new Error('请输入算式')
  if (source.length > 500) throw new Error('算式过长（最多 500 字符）')
  const engine = angleMode === 'deg' ? mathDeg : mathRad
  let result
  try {
    result = engine.evaluate(source)
  } catch (e) {
    const msg = String(e?.message || e || '表达式错误')
    if (msg.includes('Undefined symbol')) throw new Error(`未定义的符号或常量：${msg.replace(/^Undefined symbol\s*/i, '')}`)
    if (msg.includes('Undefined function')) throw new Error(`未定义的函数：${msg.replace(/^Undefined function\s*/i, '')}`)
    if (msg.includes('Unexpected end of expression')) throw new Error('表达式不完整')
    throw new Error(`算式有误：${msg}`)
  }
  if (typeof result === 'number') return formatNumberShort(result)
  if (typeof result === 'bigint') return result.toString()
  if (typeof result === 'boolean') return result ? 'true' : 'false'
  if (result && typeof result === 'object' && typeof engine.format === 'function') {
    try { return engine.format(result, { precision: 12 }) } catch { /* ignore */ }
  }
  return String(result)
}

export const UNIT_CATEGORIES = [
  {
    id: 'length',
    label: '长度',
    units: [
      ['m', '米 (m)', 1],
      ['km', '千米 (km)', 1000],
      ['cm', '厘米 (cm)', 0.01],
      ['mm', '毫米 (mm)', 0.001],
      ['um', '微米 (μm)', 0.000001],
      ['mi', '英里 (mi)', 1609.344],
      ['yd', '码 (yd)', 0.9144],
      ['ft', '英尺 (ft)', 0.3048],
      ['in', '英寸 (in)', 0.0254],
      ['li', '里', 500],
    ],
  },
  {
    id: 'weight',
    label: '重量',
    units: [
      ['kg', '千克 (kg)', 1],
      ['g', '克 (g)', 0.001],
      ['mg', '毫克 (mg)', 0.000001],
      ['t', '吨 (t)', 1000],
      ['lb', '磅 (lb)', 0.45359237],
      ['oz', '盎司 (oz)', 0.028349523125],
      ['jin', '斤', 0.5],
      ['liang', '两', 0.05],
    ],
  },
  {
    id: 'area',
    label: '面积',
    units: [
      ['m2', '平方米 (m²)', 1],
      ['km2', '平方千米 (km²)', 1000000],
      ['cm2', '平方厘米 (cm²)', 0.0001],
      ['ha', '公顷 (ha)', 10000],
      ['mu', '亩', 666.6666666667],
      ['ft2', '平方英尺 (ft²)', 0.09290304],
      ['acre', '英亩 (acre)', 4046.8564224],
    ],
  },
  {
    id: 'volume',
    label: '体积',
    units: [
      ['l', '升 (L)', 1],
      ['ml', '毫升 (mL)', 0.001],
      ['m3', '立方米 (m³)', 1000],
      ['cm3', '立方厘米 (cm³)', 0.001],
      ['gal', '美制加仑 (gal)', 3.785411784],
      ['ft3', '立方英尺 (ft³)', 28.316846592],
    ],
  },
  {
    id: 'temperature',
    label: '温度',
    units: [
      ['c', '摄氏度 (°C)', 1],
      ['f', '华氏度 (°F)', 1],
      ['k', '开尔文 (K)', 1],
    ],
  },
  {
    id: 'data',
    label: '数据',
    units: [
      ['b', '字节 (B)', 1],
      ['kb', '千字节 (KB)', 1000],
      ['mb', '兆字节 (MB)', 1000000],
      ['gb', '吉字节 (GB)', 1000000000],
      ['tb', '太字节 (TB)', 1000000000000],
      ['kib', 'KiB (1024 B)', 1024],
      ['mib', 'MiB (1024² B)', 1048576],
      ['gib', 'GiB (1024³ B)', 1073741824],
    ],
  },
  {
    id: 'time',
    label: '时间',
    units: [
      ['ms', '毫秒 (ms)', 0.001],
      ['s', '秒 (s)', 1],
      ['min', '分钟 (min)', 60],
      ['h', '小时 (h)', 3600],
      ['day', '天 (day)', 86400],
      ['week', '周 (week)', 604800],
    ],
  },
  {
    id: 'speed',
    label: '速度',
    units: [
      ['ms_s', '米/秒 (m/s)', 1],
      ['kmh', '千米/时 (km/h)', 1 / 3.6],
      ['mph', '英里/时 (mph)', 0.44704],
      ['knot', '节 (kn)', 0.5144444444],
    ],
  },
]

export function getUnitCategory(id) {
  return UNIT_CATEGORIES.find((c) => c.id === id) || UNIT_CATEGORIES[0]
}

function toCelsius(value, unitId) {
  if (unitId === 'f') return (value - 32) * 5 / 9
  if (unitId === 'k') return value - 273.15
  return value
}

function fromCelsius(value, unitId) {
  if (unitId === 'f') return value * 9 / 5 + 32
  if (unitId === 'k') return value + 273.15
  return value
}

export function convertUnit(categoryId, value, fromId, toId) {
  const num = Number(value)
  if (!Number.isFinite(num)) throw new Error('请输入有效数字')
  const category = getUnitCategory(categoryId)
  if (category.id === 'temperature') {
    return fromCelsius(toCelsius(num, fromId), toId)
  }
  const from = category.units.find((u) => u[0] === fromId)
  const to = category.units.find((u) => u[0] === toId)
  if (!from || !to) throw new Error('未知单位')
  return num * from[2] / to[2]
}

// ---------- 程序员计算器 ----------
const RADIX_LABEL = { 2: '二进制', 8: '八进制', 10: '十进制', 16: '十六进制' }
const DIGIT_PATTERN = { 2: /^[01]+$/, 8: /^[0-7]+$/, 10: /^[0-9]+$/, 16: /^[0-9a-fA-F]+$/ }

export function parseBigIntInput(input, radix) {
  if (!DIGIT_PATTERN[radix]) throw new Error('不支持的进制')
  let s = String(input ?? '').trim().replace(/[\s_]/g, '')
  if (!s) throw new Error('请输入数值')
  let neg = false
  if (s.startsWith('-')) {
    neg = true
    s = s.slice(1)
  }
  if (radix === 16 && /^0x/i.test(s)) s = s.slice(2)
  if (radix === 2 && /^0b/i.test(s)) s = s.slice(2)
  if (radix === 8 && /^0o/i.test(s)) s = s.slice(2)
  if (!s) throw new Error('请输入数值')
  if (s.length > 128) throw new Error('数值过长（最多 128 位）')
  if (!DIGIT_PATTERN[radix].test(s)) throw new Error(`不是有效的${RADIX_LABEL[radix]}数字`)
  const prefix = radix === 16 ? '0x' : radix === 8 ? '0o' : radix === 2 ? '0b' : ''
  const value = BigInt(prefix + s)
  return neg ? -value : value
}

export function formatBigInt(value, radix) {
  const neg = value < 0n
  const abs = neg ? -value : value
  return `${neg ? '-' : ''}${abs.toString(radix).toUpperCase()}`
}

export function programmerConvert(input, radix) {
  const value = parseBigIntInput(input, radix)
  return {
    dec: formatBigInt(value, 10),
    hex: formatBigInt(value, 16),
    bin: formatBigInt(value, 2),
    oct: formatBigInt(value, 8),
  }
}

export const PROGRAMMER_OPS = [
  ['and', 'AND (与)'],
  ['or', 'OR (或)'],
  ['xor', 'XOR (异或)'],
  ['add', 'ADD (+)'],
  ['sub', 'SUB (−)'],
  ['mul', 'MUL (×)'],
  ['div', 'DIV (÷)'],
  ['mod', 'MOD (取余)'],
  ['shl', 'SHL (左移)'],
  ['shr', 'SHR (右移)'],
]

export function programmerBinary(inputA, radixA, inputB, radixB, op) {
  const a = parseBigIntInput(inputA, radixA)
  const b = parseBigIntInput(inputB, radixB)
  let value
  switch (op) {
    case 'and': value = a & b; break
    case 'or': value = a | b; break
    case 'xor': value = a ^ b; break
    case 'add': value = a + b; break
    case 'sub': value = a - b; break
    case 'mul': value = a * b; break
    case 'div':
      if (b === 0n) throw new Error('除数不能为 0')
      value = a / b
      break
    case 'mod':
      if (b === 0n) throw new Error('除数不能为 0')
      value = a % b
      break
    case 'shl':
    case 'shr':
      if (b < 0n || b > 1024n) throw new Error('移位位数需在 0–1024 之间')
      value = op === 'shl' ? a << b : a >> b
      break
    default:
      throw new Error('不支持的运算')
  }
  return {
    dec: formatBigInt(value, 10),
    hex: formatBigInt(value, 16),
    bin: formatBigInt(value, 2),
    oct: formatBigInt(value, 8),
  }
}

// ---------- 密码工具 ----------
export const PASSWORD_CHARSETS = {
  lowercase: 'abcdefghijklmnopqrstuvwxyz',
  uppercase: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ',
  digits: '0123456789',
  symbols: '!@#$%^&*()-_=+[]{};:,.?/~',
}

export const AMBIGUOUS_PASSWORD_CHARS = '0Oo1lI|`\'",;:.'

export function buildPasswordSets(options = {}) {
  const {
    lowercase = true,
    uppercase = true,
    digits = true,
    symbols = true,
    excludeAmbiguous = false,
  } = options
  const flags = { lowercase, uppercase, digits, symbols }
  const sets = []
  for (const key of ['lowercase', 'uppercase', 'digits', 'symbols']) {
    if (!flags[key]) continue
    let set = PASSWORD_CHARSETS[key]
    if (excludeAmbiguous) {
      set = Array.from(set).filter((ch) => !AMBIGUOUS_PASSWORD_CHARS.includes(ch)).join('')
    }
    if (set) sets.push(set)
  }
  if (!sets.length) throw new Error('至少选择一种字符类型')
  return { sets, pool: sets.join('') }
}

export function passwordPoolSize(options = {}) {
  return buildPasswordSets(options).pool.length
}

function cryptoRandomInt(max) {
  if (!Number.isInteger(max) || max <= 0) throw new Error('随机范围无效')
  const cryptoObj = globalThis.crypto
  if (!cryptoObj?.getRandomValues) throw new Error('当前环境不支持安全随机数（Web Crypto）')
  const limit = Math.floor(0x100000000 / max) * max
  const buf = new Uint32Array(1)
  let value
  do {
    cryptoObj.getRandomValues(buf)
    value = buf[0]
  } while (value >= limit)
  return value % max
}

export function generatePassword(options = {}) {
  const {
    length = 20,
    lowercase = true,
    uppercase = true,
    digits = true,
    symbols = true,
    excludeAmbiguous = false,
  } = options
  const n = Number(length)
  if (!Number.isInteger(n) || n < 4 || n > 256) throw new Error('密码长度需为 4–256 的整数')
  const { sets, pool } = buildPasswordSets({ lowercase, uppercase, digits, symbols, excludeAmbiguous })
  if (n < sets.length) throw new Error(`密码长度不能小于所选字符集数量（${sets.length}）`)
  const chars = sets.map((set) => set[cryptoRandomInt(set.length)])
  while (chars.length < n) chars.push(pool[cryptoRandomInt(pool.length)])
  for (let i = chars.length - 1; i > 0; i -= 1) {
    const j = cryptoRandomInt(i + 1)
    const tmp = chars[i]
    chars[i] = chars[j]
    chars[j] = tmp
  }
  return chars.join('')
}

export function estimatePasswordEntropy(length, poolSize) {
  const n = Number(length)
  const p = Number(poolSize)
  if (!Number.isFinite(n) || !Number.isFinite(p) || n <= 0 || p <= 1) return 0
  return Number((n * Math.log2(p)).toFixed(1))
}

export const PASSWORD_SCORE_LABELS = ['很弱', '弱', '一般', '强', '很强']

export function passwordScoreLabel(score) {
  return PASSWORD_SCORE_LABELS[Math.max(0, Math.min(4, Number(score) || 0))]
}

// ---------- 汉字笔顺 ----------
const HANZI_RE = /^[\u3400-\u4DBF\u4E00-\u9FFF\uF900-\uFAFF]$/u

export function isHanziChar(ch) {
  return typeof ch === 'string' && Array.from(ch).length === 1 && HANZI_RE.test(ch)
}

export function extractHanziChars(input, max = 12) {
  const out = []
  const seen = new Set()
  for (const ch of Array.from(String(input ?? ''))) {
    if (!isHanziChar(ch) || seen.has(ch)) continue
    seen.add(ch)
    out.push(ch)
    if (out.length >= max) break
  }
  return out
}

export function hanziDataUrl(char) {
  return `/hanzi-data/${encodeURIComponent(char)}.json`
}

// ---------- ZIP ----------
export function safeDownloadName(name, fallback = 'download') {
  const cleaned = String(name ?? '')
    .replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_')
    .replace(/^\.+/, '')
    .trim()
  return cleaned || fallback
}

export function sanitizeZipPath(name) {
  const parts = String(name ?? '')
    .replace(/\\/g, '/')
    .split('/')
    .filter((p) => p && p !== '.' && p !== '..')
    .map((p) => p.replace(/[\u0000-\u001f]/g, ''))
  const joined = parts.join('/')
  return joined || 'file'
}

export function makeUniqueZipPath(path, used) {
  if (!used.has(path)) {
    used.add(path)
    return path
  }
  const slash = path.lastIndexOf('/')
  const dir = slash >= 0 ? path.slice(0, slash + 1) : ''
  const base = slash >= 0 ? path.slice(slash + 1) : path
  const dot = base.lastIndexOf('.')
  const stem = dot > 0 ? base.slice(0, dot) : base
  const ext = dot > 0 ? base.slice(dot) : ''
  let i = 1
  let candidate = `${dir}${stem} (${i})${ext}`
  while (used.has(candidate)) {
    i += 1
    candidate = `${dir}${stem} (${i})${ext}`
  }
  used.add(candidate)
  return candidate
}
