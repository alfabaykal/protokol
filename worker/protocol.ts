import type { Protocol, Task } from '../shared/contract'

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
 * даёт null, а лишние поля отбрасываются.
 */
export function parseProtocol(raw: string): Protocol | null {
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
    const { title, owner, deadline } = item as Record<string, unknown>
    const cleanTitle = cleanString(title, MAX_FIELD_LENGTH)
    if (!cleanTitle) return null
    const task: Task = { title: cleanTitle }
    const cleanOwner = cleanString(owner, MAX_FIELD_LENGTH)
    const cleanDeadline = cleanString(deadline, MAX_FIELD_LENGTH)
    if (cleanOwner) task.owner = cleanOwner
    if (cleanDeadline) task.deadline = cleanDeadline
    cleanTasks.push(task)
  }
  return { summary: cleanSummary, tasks: cleanTasks }
}
