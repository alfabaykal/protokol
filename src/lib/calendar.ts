import type { Task } from '../../shared/contract'
import { addDays, weekStart } from '../../shared/days'

/** Задача, у которой срок приходится на определённый день. */
export type DatedTask = Task & { due: string }

export const isDated = (task: Task): task is DatedTask => task.due !== undefined

export interface Week {
  /** Семь дней с понедельника по воскресенье. */
  days: string[]
  /** Перед этой неделей пропущены пустые недели. */
  gapBefore: boolean
}

/** Сколько недель подряд показываем целиком. Если сроки разнесены дальше, пустые недели сворачиваются. */
const UNBROKEN_WEEKS = 6

/**
 * Недели календаря: от сегодняшней (или от самого раннего срока, если он уже прошёл) до недели последнего срока.
 */
export function calendarWeeks(dues: string[], today: string): Week[] {
  const marked = [today, ...dues].sort()
  const first = weekStart(marked[0])
  const last = weekStart(marked[marked.length - 1])
  const busy = new Set(marked.map(weekStart))

  const starts: string[] = []
  for (let start = first; start <= last; start = addDays(start, 7)) starts.push(start)
  const shown = starts.length > UNBROKEN_WEEKS ? starts.filter((start) => busy.has(start)) : starts

  return shown.map((start, index) => ({
    days: Array.from({ length: 7 }, (_, offset) => addDays(start, offset)),
    gapBefore: index > 0 && addDays(shown[index - 1], 7) !== start,
  }))
}

export interface Agenda {
  day: string
  tasks: DatedTask[]
}

/** Сроки по дням, от ближайшего к дальнему; внутри дня порядок встречи. */
export function agenda(tasks: DatedTask[]): Agenda[] {
  const days = new Map<string, DatedTask[]>()
  for (const task of tasks) {
    const own = days.get(task.due)
    if (own) own.push(task)
    else days.set(task.due, [task])
  }
  return [...days].map(([day, own]) => ({ day, tasks: own })).sort((a, b) => (a.day < b.day ? -1 : 1))
}

/** Экранирование текста по RFC 5545, раздел 3.3.11. */
const escapeText = (value: string) => value.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n')

const encoder = new TextEncoder()

/** Строка длиннее 75 байт переносится с пробелом в начале продолжения (RFC 5545, раздел 3.1). Символ при этом не режется. */
function fold(line: string): string {
  const parts: string[] = []
  let current = ''
  let size = 0
  for (const char of line) {
    const bytes = encoder.encode(char).length
    // У продолжения один байт уже занят пробелом.
    const limit = parts.length === 0 ? 75 : 74
    if (size + bytes > limit) {
      parts.push(current)
      current = ''
      size = 0
    }
    current += char
    size += bytes
  }
  parts.push(current)
  return parts.join('\r\n ')
}

const compact = (day: string) => day.replace(/-/g, '')

export interface CalendarFileOptions {
  /** Момент создания файла. */
  now: Date
  /** Уникальный идентификатор события для задачи. */
  uid(task: DatedTask): string
}

/**
 * Файл iCalendar со сроками: одно событие на весь день для каждой задачи.
 * Его открывают Google Календарь, Apple Календарь, Outlook и Яндекс Календарь.
 */
export function toCalendarFile(tasks: DatedTask[], { now, uid }: CalendarFileOptions): string {
  const stamp = now.toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '')
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Protokol//Meeting tasks//RU', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH']
  for (const task of tasks) {
    lines.push(
      'BEGIN:VEVENT',
      `UID:${uid(task)}`,
      `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${compact(task.due)}`,
      // Конец события на весь день не включается: это следующий день.
      `DTEND;VALUE=DATE:${compact(addDays(task.due, 1))}`,
      `SUMMARY:${escapeText(task.owner ? `${task.owner}: ${task.title}` : task.title)}`,
    )
    if (task.deadline) lines.push(`DESCRIPTION:${escapeText(`Срок со встречи: ${task.deadline}`)}`)
    // Срок не занимает день: в календаре человек остаётся свободен.
    lines.push('TRANSP:TRANSPARENT', 'END:VEVENT')
  }
  lines.push('END:VCALENDAR')
  return lines.map(fold).join('\r\n') + '\r\n'
}
