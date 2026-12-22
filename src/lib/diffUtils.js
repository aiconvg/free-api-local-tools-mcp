import { createTwoFilesPatch, diffChars, diffLines, diffWords } from 'diff'

export const DIFF_MODES = [
  { value: 'lines', label: '按行对比' },
  { value: 'words', label: '按词对比' },
  { value: 'chars', label: '按字符对比' },
]

const MODE_FN = {
  lines: diffLines,
  words: diffWords,
  chars: diffChars,
}

export function countLines(value) {
  const s = String(value || '')
  if (!s) return 0
  const parts = s.split('\n')
  if (parts[parts.length - 1] === '') parts.pop()
  return parts.length || 0
}

export function computeDiff(left, right, mode = 'lines') {
  const fn = MODE_FN[mode] || diffLines
  const parts = fn(String(left ?? ''), String(right ?? '')).map((p) => ({
    value: p.value,
    added: !!p.added,
    removed: !!p.removed,
  }))
  const stats = {
    addedChars: 0,
    removedChars: 0,
    addedLines: 0,
    removedLines: 0,
    addedParts: 0,
    removedParts: 0,
  }
  for (const p of parts) {
    if (p.added) {
      stats.addedChars += p.value.length
      stats.addedLines += countLines(p.value)
      stats.addedParts += 1
    } else if (p.removed) {
      stats.removedChars += p.value.length
      stats.removedLines += countLines(p.value)
      stats.removedParts += 1
    }
  }
  return { parts, stats, mode }
}

export function buildUnifiedPatch(left, right, leftName = '原文本', rightName = '新文本') {
  return createTwoFilesPatch(leftName, rightName, String(left ?? ''), String(right ?? ''), '', '', { context: 3 })
}
