/** Календарные дни без времени и часового пояса: строки вида 2026-12-23. Одни и те же правила на странице и на сервере. */

const DAY_MS = 86_400_000
const PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/

const format = (time: number) => new Date(time).toISOString().slice(0, 10)

function toTime(day: string): number {
  const [, year, month, date] = PATTERN.exec(day)!
  return Date.UTC(Number(year), Number(month) - 1, Number(date))
}

/** Настоящий день календаря: 2026-02-30 не подходит. */
export function isDay(value: unknown): value is string {
  return typeof value === 'string' && PATTERN.test(value) && format(toTime(value)) === value
}

export function addDays(day: string, count: number): string {
  return format(toTime(day) + count * DAY_MS)
}

/** День недели: 0 — понедельник, 6 — воскресенье. */
export function weekdayIndex(day: string): number {
  return (new Date(toTime(day)).getUTCDay() + 6) % 7
}

/** Понедельник той недели, в которую попадает день. */
export function weekStart(day: string): string {
  return addDays(day, -weekdayIndex(day))
}

/** День по часам пользователя: «завтра» на встрече считают от него, а не от UTC. */
export function localDay(now: Date): string {
  return format(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()))
}

/** День для показа: Intl получает полночь UTC и форматирует в UTC, поэтому дата не съезжает. */
export function dayAsDate(day: string): Date {
  return new Date(toTime(day))
}
