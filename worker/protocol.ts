import type { Protocol, Task } from '../shared/contract'
import { isDay } from '../shared/days'
import { locateQuote } from './quotes'

const MAX_TASKS = 100
const MAX_FIELD_LENGTH = 500
const MAX_SUMMARY_LENGTH = 3000

function cleanString(value: unknown, maxLength: number): string | undefined {
  if (typeof value !== 'string') return undefined
  const trimmed = value.trim()
  return trimmed.length > 0 ? trimmed.slice(0, maxLength) : undefined
}

/**
 * Разбирает ответ модели. Модели мы не доверяем: всё, что не похоже на протокол,
 * даёт null, лишние поля отбрасываются, а цитата остаётся, только если она нашлась в тексте встречи.
 */
export function parseProtocol(raw: string, text: string): Protocol | null {
  let data: unknown
  try {
    data = JSON.parse(raw)
  } catch {
    return null
  }
  if (typeof data !== 'object' || data === null) return null
  const { summary, tasks } = data as Record<string, unknown>

  const cleanSummary = cleanString(summary, MAX_SUMMARY_LENGTH)
  if (!cleanSummary || !Array.isArray(tasks)) return null

  const cleanTasks: Task[] = []
  for (const item of tasks.slice(0, MAX_TASKS)) {
    if (typeof item !== 'object' || item === null) return null
    const { title, owner, deadline, due, quote } = item as Record<string, unknown>
    const cleanTitle = cleanString(title, MAX_FIELD_LENGTH)
    if (!cleanTitle) return null
    const task: Task = { title: cleanTitle }
    const cleanOwner = cleanString(owner, MAX_FIELD_LENGTH)
    const cleanDeadline = cleanString(deadline, MAX_FIELD_LENGTH)
    if (cleanOwner) task.owner = cleanOwner
    if (cleanDeadline) task.deadline = cleanDeadline
    // День без срока в словах участников не показываем: его нечем подтвердить.
    if (cleanDeadline && isDay(due)) task.due = due
    const span = typeof quote === 'string' ? locateQuote(text, quote) : undefined
    if (span) task.quote = span
    cleanTasks.push(task)
  }
  return { summary: cleanSummary, tasks: cleanTasks }
}
