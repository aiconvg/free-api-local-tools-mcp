import { XMLBuilder, XMLParser, XMLValidator } from 'fast-xml-parser'
import Papa from 'papaparse'
import SparkMD5 from 'spark-md5'
import { parse as parseToml, stringify as stringifyToml } from 'smol-toml'
import { parse as parseYaml, stringify as stringifyYaml } from 'yaml'

export const FORMATS = [
  { value: 'json', label: 'JSON' },
  { value: 'yaml', label: 'YAML' },
  { value: 'toml', label: 'TOML' },
  { value: 'csv', label: 'CSV' },
  { value: 'xml', label: 'XML' },
]

const XML_OPTIONS = {
  ignoreAttributes: false,
  attributeNamePrefix: '@_',
  textNodeName: '#text',
  parseTagValue: false,
  parseAttributeValue: false,
  trimValues: true,
}

function friendlyError(prefix, err) {
  const msg = err && err.message ? err.message : String(err || '未知错误')
  return new Error(`${prefix}：${msg}`)
}

function normalizeCsvValue(value) {
  if (value === null || value === undefined) return ''
  if (typeof value === 'object') return JSON.stringify(value)
  return value
}

function normalizeCsvRows(value) {
  const rows = Array.isArray(value) ? value : [value]
  return rows.map((row) => {
    if (Array.isArray(row)) return row.map(normalizeCsvValue)
    if (row && typeof row === 'object') {
      const out = {}
      for (const [k, v] of Object.entries(row)) out[k] = normalizeCsvValue(v)
      return out
    }
    return { value: normalizeCsvValue(row) }
  })
}

function normalizeXmlInput(data) {
  if (Array.isArray(data)) return { root: { item: data } }
  if (data && typeof data === 'object') {
    const keys = Object.keys(data)
    const hasMeta = keys.some((k) => k.startsWith('@_') || k === '#text')
    if (keys.length === 1 || hasMeta) return data
    return { root: data }
  }
  return { root: data }
}

export function parseData(text, format) {
  const src = String(text ?? '')
  if (!src.trim()) throw new Error('输入内容为空')
  try {
    if (format === 'json') return JSON.parse(src)
    if (format === 'yaml') return parseYaml(src)
    if (format === 'toml') return parseToml(src)
    if (format === 'csv') {
      const result = Papa.parse(src, { header: true, skipEmptyLines: 'greedy', transformHeader: (h) => h.trim() })
      if (result.errors && result.errors.length) {
        const e = result.errors[0]
        throw new Error(`第 ${(e.row ?? 0) + 1} 行：${e.message || '格式错误'}`)
      }
      if (!result.data || result.data.length === 0) throw new Error('没有解析到数据行')
      return result.data
    }
    if (format === 'xml') {
      const valid = XMLValidator.validate(src)
      if (valid !== true) {
        const e = valid.err || valid
        const pos = e.line ? `（第 ${e.line} 行，第 ${e.col ?? 0} 列）` : ''
        throw new Error(`${e.msg || 'XML 格式错误'}${pos}`)
      }
      return new XMLParser(XML_OPTIONS).parse(src)
    }
  } catch (err) {
    throw friendlyError(`${String(format).toUpperCase()} 解析失败`, err)
  }
  throw new Error(`不支持的格式：${format}`)
}

export function serializeData(data, format, { compact = false } = {}) {
  try {
    if (format === 'json') return JSON.stringify(data, null, compact ? 0 : 2) + '\n'
    if (format === 'yaml') return stringifyYaml(data, { lineWidth: 0 })
    if (format === 'toml') return stringifyToml(data)
    if (format === 'csv') return Papa.unparse(normalizeCsvRows(data), { newline: '\n' }) + '\n'
    if (format === 'xml') {
      const builder = new XMLBuilder({
        ...XML_OPTIONS,
        format: !compact,
        suppressEmptyNode: true,
      })
      return builder.build(normalizeXmlInput(data)) + (compact ? '' : '\n')
    }
  } catch (err) {
    throw friendlyError(`${String(format).toUpperCase()} 生成失败`, err)
  }
  throw new Error(`不支持的格式：${format}`)
}

export function convertData(text, from, to, { compact = false } = {}) {
  const data = parseData(text, from)
  return serializeData(data, to, { compact })
}

export function formatData(text, format) {
  return serializeData(parseData(text, format), format)
}

export function validateData(text, format) {
  const data = parseData(text, format)
  return summarizeData(data)
}

export function minifyData(text, format) {
  if (format === 'yaml' || format === 'toml') {
    throw new Error('YAML / TOML 为缩进格式，暂不支持压缩；可使用格式化或校验')
  }
  return serializeData(parseData(text, format), format, { compact: true })
}

export function summarizeData(data) {
  if (Array.isArray(data)) return `校验通过：数组，共 ${data.length} 项`
  if (data && typeof data === 'object') return `校验通过：对象，共 ${Object.keys(data).length} 个顶层键`
  if (data === null) return '校验通过：null'
  return `校验通过：${typeof data}`
}

// ---------- Base64 / URL ----------
function bytesToBinary(bytes) {
  let binary = ''
  const chunk = 0x8000
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk))
  }
  return binary
}

export function utf8ToBase64(text) {
  return btoa(bytesToBinary(new TextEncoder().encode(String(text ?? ''))))
}

export function base64ToUtf8(value) {
  const clean = String(value ?? '').replace(/\s+/g, '')
  if (!clean) return ''
  let binary
  try {
    binary = atob(clean)
  } catch {
    throw new Error('Base64 格式不合法，请检查输入')
  }
  const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0))
  return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
}

export function base64UrlEncode(text) {
  return utf8ToBase64(text).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '')
}

export function base64UrlDecode(value) {
  let s = String(value ?? '').trim().replace(/-/g, '+').replace(/_/g, '/')
  while (s.length % 4) s += '='
  return base64ToUtf8(s)
}

export function urlEncode(text) {
  return encodeURIComponent(String(text ?? ''))
}

export function urlDecode(text) {
  try {
    return decodeURIComponent(String(text ?? ''))
  } catch {
    throw new Error('URL 编码不合法，请检查 % 转义序列')
  }
}

// ---------- 时间戳 ----------
export function parseTimestamp(input) {
  const raw = String(input ?? '').trim()
  if (!raw) throw new Error('请输入时间戳或日期时间')
  let date
  if (/^-?\d+(\.\d+)?$/.test(raw)) {
    const n = Number(raw)
    const ms = Math.abs(n) >= 1e11 ? n : n * 1000
    date = new Date(ms)
  } else {
    date = new Date(raw)
  }
  if (Number.isNaN(date.getTime())) throw new Error('无法识别的时间格式，支持秒/毫秒时间戳或日期字符串')
  return {
    input: raw,
    ms: date.getTime(),
    seconds: Math.floor(date.getTime() / 1000),
    iso: date.toISOString(),
    utc: date.toUTCString(),
    local: date.toLocaleString('zh-CN', { hour12: false }),
  }
}

// ---------- 正则测试 ----------
export function testRegex(pattern, flags, text, limit = 200) {
  if (!pattern) throw new Error('请输入正则表达式')
  const source = String(text ?? '')
  const flagStr = String(flags ?? '')
  const re = new RegExp(pattern, flagStr)
  const matches = []
  if (flagStr.includes('g')) {
    const rx = new RegExp(pattern, flagStr)
    let m
    while ((m = rx.exec(source)) !== null) {
      matches.push({
        text: m[0],
        index: m.index,
        groups: Array.from(m).slice(1),
        named: m.groups || null,
      })
      if (m[0].length === 0) rx.lastIndex += 1
      if (matches.length >= limit) break
    }
  } else {
    const m = re.exec(source)
    if (m) {
      matches.push({
        text: m[0],
        index: m.index,
        groups: Array.from(m).slice(1),
        named: m.groups || null,
      })
    }
  }
  return { matches, count: matches.length, truncated: matches.length >= limit }
}

// ---------- 哈希 ----------
export function bytesToHex(bytes) {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
}

export function md5OfBytes(buffer) {
  return SparkMD5.ArrayBuffer.hash(buffer)
}

export async function hashBuffer(buffer) {
  const out = { md5: md5OfBytes(buffer) }
  const subtle = globalThis.crypto && globalThis.crypto.subtle
  if (!subtle) throw new Error('当前浏览器不支持 WebCrypto，无法计算 SHA 系列哈希')
  for (const [key, algo] of [
    ['sha1', 'SHA-1'],
    ['sha256', 'SHA-256'],
    ['sha384', 'SHA-384'],
    ['sha512', 'SHA-512'],
  ]) {
    const digest = await subtle.digest(algo, buffer)
    out[key] = bytesToHex(new Uint8Array(digest))
  }
  return out
}

export function hashText(text) {
  const bytes = new TextEncoder().encode(String(text ?? ''))
  return hashBuffer(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength))
}
