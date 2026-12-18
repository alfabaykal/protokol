import { useMemo, useState } from 'react'
import type { Task } from '../../../shared/contract'
import { dayAsDate } from '../../../shared/days'
import { agenda, calendarWeeks, isDated, toCalendarFile, type DatedTask } from '@/lib/calendar'
import { NO_OWNER_TITLE } from '@/lib/format'

interface Props {
  tasks: Task[]
  /** День, от которого считались сроки. */
  today: string
}

const WEEKDAYS = ['пн', 'вт', 'ср', 'чт', 'пт', 'сб', 'вс']
const UTC = { timeZone: 'UTC' } as const
const longDay = new Intl.DateTimeFormat('ru', { ...UTC, weekday: 'long', day: 'numeric', month: 'long' })
const dayAndMonth = new Intl.DateTimeFormat('ru', { ...UTC, day: 'numeric', month: 'long' })
const shortMonth = new Intl.DateTimeFormat('ru', { ...UTC, month: 'short' })

const capitalize = (value: string) => value.charAt(0).toUpperCase() + value.slice(1)
const monthOf = (day: string) => shortMonth.format(dayAsDate(day)).replace('.', '')
/** Сколько имён помещается в клетку дня. */
const NAMES_IN_CELL = 3

/** null — показаны задачи всех. */
type Filter = { owner: string | undefined } | null

const matches = (filter: Filter) => (task: Task) => filter === null || task.owner === filter.owner

/** Подпись под задачей в списке сроков: чья она и как срок назвали на встрече. */
const detail = (task: Task) => [task.owner ?? NO_OWNER_TITLE, task.deadline].filter(Boolean).join(', ')

/** Сроки на календаре: сетка недель, список по дням, фильтр по исполнителю и файл для своего календаря. */
export function DeadlineCalendar({ tasks, today }: Props) {
  const [filter, setFilter] = useState<Filter>(null)
  /** Когда и под каким номером составлен этот календарь. */
  const [created] = useState(() => ({ at: new Date(), id: crypto.randomUUID() }))
  const [activeDay, setActiveDay] = useState<string | null>(null)

  const dated = useMemo(() => tasks.filter(isDated), [tasks])
  const shown = useMemo(() => dated.filter(matches(filter)), [dated, filter])
  /** Срок назвали, но на один день он не указывает: «на следующей неделе». */
  const undated = tasks.filter((task) => task.deadline && !isDated(task)).filter(matches(filter))

  // Люди в порядке встречи, задачи без ответственного последними.
  const owners = [...new Set(dated.map((task) => task.owner))].sort((a, b) => Number(a === undefined) - Number(b === undefined))
  // Сетка не зависит от фильтра: при переключении людей дни остаются на своих местах.
  const weeks = calendarWeeks(dated.map((task) => task.due), today)
  const byDay = new Map<string, DatedTask[]>()
  for (const task of shown) byDay.set(task.due, [...(byDay.get(task.due) ?? []), task])
  const days = agenda(shown)

  // Файл целиком лежит в адресе ссылки: скачивание остаётся обычным переходом по ссылке, без временных объектов в памяти.
  // Номер события привязан к задаче: тот, кто скачал сроки всех, а потом одного человека, не получит дубли в календаре.
  const fileUrl = useMemo(() => {
    const file = toCalendarFile(shown, { now: created.at, uid: (task) => `${created.id}-${dated.indexOf(task)}@protokol` })
    return `data:text/calendar;charset=utf-8,${encodeURIComponent(file)}`
  }, [shown, dated, created])

  const firstDay = weeks[0].days[0]
  const lastDay = weeks[weeks.length - 1].days[6]
  const chip = 'cursor-pointer rounded-full border px-3 py-1 text-sm leading-5'
  const chipState = (pressed: boolean) => (pressed ? 'border-ink bg-ink text-page' : 'border-line hover:border-muted')

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        {owners.length > 1 ? (
          <div role="group" aria-label="Чьи сроки показать" className="flex flex-wrap gap-1.5">
            <button type="button" aria-pressed={filter === null} onClick={() => setFilter(null)} className={`${chip} ${chipState(filter === null)}`}>
              Все
            </button>
            {owners.map((owner) => {
              const pressed = filter !== null && filter.owner === owner
              return (
                <button key={owner ?? ''} type="button" aria-pressed={pressed} onClick={() => setFilter({ owner })} className={`${chip} ${chipState(pressed)}`}>
                  {owner ?? NO_OWNER_TITLE}
                </button>
              )
            })}
          </div>
        ) : (
          <span />
        )}
        <a href={fileUrl} download="protokol-sroki.ics" className="rounded-md px-1 text-sm font-medium text-accent underline-offset-4 hover:underline">
          Скачать для календаря
        </a>
      </div>

      {/* На широком экране сетка и список стоят рядом: всё видно без прокрутки. */}
      <div className="mt-5 grid gap-x-10 gap-y-5 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div>
          <div
            role="img"
            aria-label={`Календарь сроков с ${dayAndMonth.format(dayAsDate(firstDay))} по ${dayAndMonth.format(dayAsDate(lastDay))}`}
            className="border-b border-line"
          >
            <div className="grid grid-cols-7 pb-1.5 text-xs text-muted">
              {WEEKDAYS.map((name) => (
                <span key={name}>
                  {name}
                </span>
              ))}
            </div>
            {weeks.map((week, weekIndex) => (
              <div key={week.days[0]}>
                {week.gapBefore && <div className="border-t border-line py-1 text-center text-xs leading-4 text-muted">…</div>}
                <div className="grid grid-cols-7 border-t border-line">
                  {week.days.map((day, dayIndex) => {
                    const own = byDay.get(day) ?? []
                    const number = Number(day.slice(8))
                    const labelled = number === 1 || (dayIndex === 0 && (weekIndex === 0 || week.gapBefore))
                    return (
                      <div
                        key={day}
                        data-day={day}
                        onMouseEnter={() => own.length > 0 && setActiveDay(day)}
                        onMouseLeave={() => setActiveDay(null)}
                        className={`min-h-12 min-w-0 py-1.5 pr-1.5 sm:min-h-[5rem] ${activeDay === day ? 'bg-field' : ''}`}
                      >
                        <span
                          className={`inline-flex h-5 items-center rounded-full text-xs leading-none tabular-nums ${
                            day === today ? '-ml-1.5 bg-accent px-1.5 font-semibold text-white' : day < today || dayIndex > 4 ? 'text-muted' : ''
                          }`}
                        >
                          {number}
                          {labelled && <span className="ml-1">{monthOf(day)}</span>}
                        </span>
                        {own.length > 0 && (
                          <>
                            <span className="mt-1 flex gap-1 sm:hidden">
                              {own.map((_, index) => (
                                <span key={index} className="size-1.5 rounded-full bg-accent" />
                              ))}
                            </span>
                            <span className="mt-1 hidden flex-col gap-0.5 sm:flex">
                              {own.slice(0, NAMES_IN_CELL).map((task, index) => (
                                <span key={index} className="truncate rounded-[3px] bg-mark px-1.5 text-[0.6875rem] leading-[1.125rem]">
                                  {/* Подробности стоят в списке рядом; в клетке хватает имени. */}
                              {task.owner ? <b className="font-semibold">{task.owner}</b> : task.title}
                                </span>
                              ))}
                              {own.length > NAMES_IN_CELL && <span className="text-[0.6875rem] leading-4 text-muted">ещё {own.length - NAMES_IN_CELL}</span>}
                            </span>
                          </>
                        )}
                      </div>
                    )
                  })}
                </div>
              </div>
            ))}
          </div>
          <p className="mt-4 text-sm leading-5 text-muted">Файл .ics открывается в Google Календаре, Apple Календаре, Outlook и Яндекс Календаре.</p>
        </div>
        <div>
          <ol className="lg:-mt-2">
            {days.map(({ day, tasks: own }) => (
              <li
                key={day}
                onMouseEnter={() => setActiveDay(day)}
                onMouseLeave={() => setActiveDay(null)}
                className={`-mx-3 rounded-lg px-3 py-2 ${activeDay === day ? 'bg-field' : ''}`}
              >
                <p className="text-sm leading-5 font-semibold">
                  <time dateTime={day}>{capitalize(longDay.format(dayAsDate(day)))}</time>
                  {day === today && <span className="font-normal text-muted">, сегодня</span>}
                </p>
                <ul className="mt-1 space-y-1.5">
                  {own.map((task, index) => (
                    <li key={index} className="leading-6">
                      {task.title}
                      <span className="block text-sm leading-5 text-muted">{detail(task)}</span>
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ol>
          {undated.length > 0 && (
            <div className="mt-3">
              <p className="text-sm leading-5 font-semibold text-muted">Без точной даты</p>
              <ul className="mt-1 space-y-1.5">
                {undated.map((task, index) => (
                  <li key={index} className="leading-6">
                    {task.title}
                    <span className="block text-sm leading-5 text-muted">{detail(task)}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
