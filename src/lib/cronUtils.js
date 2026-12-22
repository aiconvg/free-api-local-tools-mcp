// Cron 表达式解析与未来执行时间（croner + cronstrue，纯前端）
import { Cron } from 'croner'
import cronstrue from 'cronstrue/i18n'

export const CRON_TIMEZONES = [
  { value: 'Asia/Shanghai', label: '北京时间（Asia/Shanghai）' },
  { value: 'UTC', label: 'UTC' },
  { value: 'Asia/Tokyo', label: '东京（Asia/Tokyo）' },
  { value: 'America/New_York', label: '纽约（America/New_York）' },
  { value: 'Europe/London', label: '伦敦（Europe/London）' },
]

export function normalizeCron(expr) {
  const parts = String(expr || '').trim().split(/\s+/).filter(Boolean)
  if (parts.length < 5 || parts.length > 6) {
    throw new Error('Cron 表达式需为 5 段（分 时 日 月 周）或 6 段（秒 分 时 日 月 周）')
  }
  return parts.join(' ')
}

export function parseCron(expr, { timezone = 'Asia/Shanghai', count = 5, from = new Date() } = {}) {
  const normalized = normalizeCron(expr)
  let description = ''
  try {
    description = cronstrue.toString(normalized, { locale: 'zh_CN', use24HourTimeFormat: true, throwExceptionOnParseError: true })
  } catch (e) {
    throw new Error(`Cron 表达式无法解析：${e?.message || normalized}`)
  }
  let cron
  try {
    cron = new Cron(normalized, { timezone, paused: true })
  } catch (e) {
    throw new Error(`Cron 表达式无效：${e?.message || normalized}`)
  }
  const n = Math.max(1, Math.min(20, Number(count) || 5))
  const next = cron.nextRuns(n, from)
  return {
    expression: normalized,
    description,
    timezone,
    fields: normalized.split(' ').length,
    next,
  }
}

export function formatLocalDateTime(date, timezone = 'Asia/Shanghai') {
  try {
    return new Intl.DateTimeFormat('zh-CN', {
      timeZone: timezone,
      year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false,
    }).format(date).replace(/\//g, '-')
  } catch {
    return date.toLocaleString('zh-CN')
  }
}
