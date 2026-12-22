// 字数统计与文本清理（纯前端本地处理）
export function analyzeText(input = '') {
  const text = String(input ?? '')
  const chars = Array.from(text).length
  const charsNoSpaces = Array.from(text.replace(/\s/g, '')).length
  const cjk = (text.match(/[\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff]/g) || []).length
  const latinWords = (text.match(/[A-Za-z0-9]+(?:['’-][A-Za-z0-9]+)*/g) || []).length
  const lines = text === '' ? 0 : text.split(/\r?\n/).length
  const nonEmptyLines = text.split(/\r?\n/).filter((l) => l.trim() !== '').length
  const paragraphs = text.trim() === '' ? 0 : text.trim().split(/\r?\n\s*\r?\n+/).filter((p) => p.trim() !== '').length
  const bytes = new TextEncoder().encode(text).length
  // 中文按 300 字/分钟、英文按 200 词/分钟估算
  const readingSeconds = Math.round((cjk / 300 + latinWords / 200) * 60)
  const readingMinutes = readingSeconds > 0 ? Math.max(1, Math.ceil(readingSeconds / 60)) : 0
  return { chars, charsNoSpaces, cjk, latinWords, words: cjk + latinWords, lines, nonEmptyLines, paragraphs, bytes, readingSeconds, readingMinutes }
}

function toHalfwidthChar(ch) {
  const code = ch.charCodeAt(0)
  if (code === 0x3000) return ' '
  if (code >= 0xff01 && code <= 0xff5e) return String.fromCharCode(code - 0xfee0)
  return ch
}

export function toHalfwidth(text = '') {
  return Array.from(String(text ?? '')).map(toHalfwidthChar).join('')
}

export function cleanText(input = '', opts = {}) {
  let text = String(input ?? '')
  if (opts.fullwidthToHalfwidth) text = toHalfwidth(text)
  if (opts.collapseSpaces) {
    text = text.split(/\r?\n/).map((line) => line.replace(/[ \t]+/g, ' ').trim()).join('\n')
  }
  if (opts.trimLines) {
    text = text.split(/\r?\n/).map((line) => line.trim()).join('\n')
  }
  if (opts.caseMode === 'upper') text = text.toUpperCase()
  if (opts.caseMode === 'lower') text = text.toLowerCase()
  let lines = text.split(/\r?\n/)
  if (opts.removeEmpty) lines = lines.filter((line) => line.trim() !== '')
  if (opts.dedupe) {
    const seen = new Set()
    lines = lines.filter((line) => {
      const key = line.trim()
      if (seen.has(key)) return false
      seen.add(key)
      return true
    })
  }
  if (opts.sort === 'asc') lines = [...lines].sort((a, b) => a.localeCompare(b, 'zh-Hans-CN'))
  if (opts.sort === 'desc') lines = [...lines].sort((a, b) => b.localeCompare(a, 'zh-Hans-CN'))
  if (opts.sort === 'length') lines = [...lines].sort((a, b) => a.length - b.length || a.localeCompare(b, 'zh-Hans-CN'))
  if (opts.removePunctuation) {
    lines = lines.map((line) => line.replace(/[\p{P}\p{S}]/gu, ''))
  }
  return lines.join('\n')
}
