import { useId, useRef } from 'react'
import type { Task } from '../../../shared/contract'
import { dayAsDate } from '../../../shared/days'
import { calendarWeeks, isDated } from '@/lib/calendar'
import { DeadlineCalendar } from './DeadlineCalendar'

interface Props {
  tasks: Task[]
  /** День, от которого считались сроки. */
  today: string
  className?: string
}

const WEEKDAYS = ['пн', 'вт', 'ср', 'чт', 'пт', 'сб', 'вс']
const UTC = { timeZone: 'UTC' } as const
const shortDay = new Intl.DateTimeFormat('ru', { ...UTC, weekday: 'short', day: 'numeric', month: 'short' })
const dayAndMonth = new Intl.DateTimeFormat('ru', { ...UTC, day: 'numeric', month: 'long' })

/** Сколько недель и ближайших сроков помещается в карточку; остальное в полном календаре. */
const WEEKS_IN_CARD = 4
const TASKS_IN_CARD = 3

const TEXT_BUTTON = 'cursor-pointer rounded-md px-1 text-sm font-medium text-accent underline-offset-4 hover:underline'

/** Сроки коротко: несколько недель и ближайшие задачи. Полный календарь с фильтром и файлом открывается поверх страницы. */
export function CalendarCard({ tasks, today, className = '' }: Props) {
  const id = useId()
  const dialog = useRef<HTMLDialogElement>(null)

  const dated = tasks.filter(isDated).sort((a, b) => (a.due < b.due ? -1 : a.due > b.due ? 1 : 0))
  const due = new Set(dated.map((task) => task.due))
  const weeks = calendarWeeks([...due], today).slice(0, WEEKS_IN_CARD)
  // Сначала то, что ещё впереди; если все сроки прошли, показываем их.
  const ahead = dated.filter((task) => task.due >= today)
  const nearest = (ahead.length > 0 ? ahead : dated).slice(0, TASKS_IN_CARD)
  const rest = dated.length - nearest.length

  return (
    <section aria-labelledby={`${id}-title`} className={`sheet px-6 py-5 sm:px-7 ${className}`}>
      <div className="flex items-baseline justify-between gap-4">
        <h2 id={`${id}-title`} className="font-serif text-lg leading-6 font-bold">
          Сроки
        </h2>
        <button type="button" className={TEXT_BUTTON} onClick={() => dialog.current?.showModal()}>
          Открыть календарь
        </button>
      </div>

      <div className="mt-3 grid gap-x-7 gap-y-4 sm:grid-cols-[auto_minmax(0,1fr)]">
        <div
          role="img"
          aria-label={`Сроки с ${dayAndMonth.format(dayAsDate(weeks[0].days[0]))} по ${dayAndMonth.format(dayAsDate(weeks[weeks.length - 1].days[6]))}`}
          className="grid grid-cols-7 sm:w-max gap-y-0.5 text-xs leading-none tabular-nums [@media(max-height:680px)]:lg:hidden"
        >
          {WEEKDAYS.map((name) => (
            <span key={name} className="flex h-6 items-center justify-center text-muted sm:w-8">
              {name}
            </span>
          ))}
          {weeks.flatMap((week) =>
            week.days.map((day, index) => (
              <span key={day} className="flex h-8 items-center justify-center sm:w-8">
                <span
                  className={`flex size-7 items-center justify-center rounded-full ${due.has(day) ? 'bg-mark font-semibold' : day < today || index > 4 ? 'text-muted' : ''} ${
                    day === today ? 'ring-[1.5px] ring-accent' : ''
                  }`}
                >
                  {Number(day.slice(8))}
                </span>
              </span>
            )),
          )}
        </div>

        <div className="min-w-0">
          <ol className="space-y-2">
            {nearest.map((task, index) => (
              <li key={index} className="min-w-0">
                <time dateTime={task.due} className="block text-xs leading-4 text-muted">
                  {shortDay.format(dayAsDate(task.due)).replace(/\./g, '')}
                  {task.due === today && ', сегодня'}
                </time>
                <span className="block truncate text-[0.9375rem] leading-5 max-lg:line-clamp-2 max-lg:whitespace-normal [@media(min-height:820px)]:line-clamp-2 [@media(min-height:820px)]:whitespace-normal">
                  {task.owner && <b className="font-semibold">{task.owner}: </b>}
                  {task.title}
                </span>
              </li>
            ))}
          </ol>
          {rest > 0 && <p className="mt-2 text-xs leading-4 text-muted">И ещё {rest} в календаре</p>}
        </div>
      </div>

      <dialog
        ref={dialog}
        aria-labelledby={`${id}-dialog`}
        // Нажатие мимо окна приходится на сам dialog (его подложку): закрываем.
        onClick={(event) => event.target === event.currentTarget && event.currentTarget.close()}
        className="calendar-dialog sheet m-auto max-h-[calc(100dvh-2rem)] w-[min(66rem,calc(100vw-2rem))] max-w-none overflow-y-auto text-ink"
      >
        <div className="px-6 pb-7 sm:px-10 sm:pb-9">
          {/* Заголовок и «Закрыть» остаются на месте, когда список сроков прокручивают. */}
          <div className="sticky top-0 z-10 -mx-6 flex items-baseline justify-between gap-4 bg-surface px-6 pt-6 pb-4 sm:-mx-10 sm:px-10 sm:pt-8">
            <h2 id={`${id}-dialog`} className="font-serif text-[1.375rem] leading-7 font-bold">
              Календарь сроков
            </h2>
            <button type="button" className={TEXT_BUTTON} onClick={() => dialog.current?.close()}>
              Закрыть
            </button>
          </div>
          <div>
            <DeadlineCalendar tasks={tasks} today={today} />
          </div>
        </div>
      </dialog>
    </section>
  )
}
