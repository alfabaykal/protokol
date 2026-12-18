import { useEffect, useId, useState, type ReactNode, type Ref } from 'react'
import type { Protocol, Span, Task } from '../../../shared/contract'
import { isDated } from '@/lib/calendar'
import { DeadlineCalendar } from './DeadlineCalendar'
import { groupMarkdown, groupTasks, NO_OWNER_TITLE, NO_TASKS_MESSAGE } from '@/lib/format'

export type SheetView =
  | { kind: 'empty' }
  /** summary — та часть резюме, которую модель уже написала. */
  | { kind: 'loading'; summary: string }
  /** source — текст, по которому составлен протокол: на него ссылаются цитаты задач. */
  /** today — день, от которого считались сроки. */
  | { kind: 'protocol'; protocol: Protocol; source: string; today: string }
  | { kind: 'not_a_meeting' }
  | { kind: 'failure'; message: string }

interface Props {
  view: SheetView
  /** Кнопки под содержимым листа: «Скопировать», «Повторить», «Всё равно обработать». */
  actions?: ReactNode
  headingRef: Ref<HTMLHeadingElement>
  /** Можно ли показывать цитаты: текст в поле не менялся с момента запроса. */
  showQuotes: boolean
  /** Пользователь смотрит на задачу (или перестал): подсветить её фразу в тексте встречи. */
  onQuote(quote: Span | null): void
}

function Section({ title, children, titleRef }: { title: string; children: ReactNode; titleRef?: Ref<HTMLHeadingElement> }) {
  return (
    <section>
      <h2 ref={titleRef} tabIndex={-1} className="font-serif text-[1.375rem] leading-7 font-bold outline-none">
        {title}
      </h2>
      <div className="mt-3">{children}</div>
    </section>
  )
}

function Skeleton({ widths }: { widths: string[] }) {
  return (
    <div aria-hidden className="space-y-3 pt-1">
      {widths.map((width, index) => (
        <div key={index} className="skeleton-line" style={{ width, animationDelay: `${index * 120}ms` }} />
      ))}
    </div>
  )
}

/** Что случилось с последним копированием: номер группы, чью кнопку нажали. */
type Copied = { group: number; ok: boolean } | null

interface TasksProps {
  protocol: Protocol
  /** Текст встречи, если цитаты можно показывать. */
  source: string | null
  onQuote(quote: Span | null): void
}

/** Задачи, собранные по исполнителям. У группы своя кнопка копирования, у задачи — её слова из встречи. */
function Tasks({ protocol, source, onQuote }: TasksProps) {
  const id = useId()
  const [copied, setCopied] = useState<Copied>(null)
  /** Задача под указателем или в фокусе. */
  const [hovered, setHovered] = useState<Task | null>(null)
  /** Задача, выбранная нажатием: на телефоне наведения нет, а фокус кнопке по касанию дают не все браузеры. */
  const [pinned, setPinned] = useState<Task | null>(null)
  const active = hovered ?? pinned

  useEffect(() => {
    if (!copied) return
    const timer = setTimeout(() => setCopied(null), 2500)
    return () => clearTimeout(timer)
  }, [copied])

  const quoteOf = (task: Task) => (source !== null ? task.quote : undefined)
  const activeQuote = active ? quoteOf(active) : undefined
  const start = activeQuote?.start
  const end = activeQuote?.end

  useEffect(() => {
    onQuote(start === undefined || end === undefined ? null : { start, end })
  }, [start, end, onQuote])

  if (protocol.tasks.length === 0) {
    return <p className="text-muted">{NO_TASKS_MESSAGE}</p>
  }

  const groups = groupTasks(protocol.tasks)

  const copy = async (group: number) => {
    try {
      await navigator.clipboard.writeText(groupMarkdown(groups[group]))
      setCopied({ group, ok: true })
    } catch {
      setCopied({ group, ok: false })
    }
  }

  const body = (task: Task, quote: Span | undefined) => (
    <>
      {task.title}
      {task.deadline && <span className="mt-0.5 block text-sm leading-5 text-muted">Срок: {task.deadline}</span>}
      {/* На узком экране текст встречи выше и не виден: фразу показываем прямо под задачей. */}
      {active === task && quote && source !== null && (
        <span className="mt-1.5 block font-serif text-[0.9375rem] leading-6 text-muted italic lg:hidden">«{source.slice(quote.start, quote.end)}»</span>
      )}
    </>
  )

  const row = '-mx-3 block w-[calc(100%+1.5rem)] rounded-lg px-3 py-2 text-left leading-6'

  return (
    <>
      <div className="divide-y divide-line">
        {groups.map((group, groupIndex) => {
          const name = group.owner ?? NO_OWNER_TITLE
          const state = copied?.group === groupIndex ? copied : null
          return (
            <section key={groupIndex} aria-labelledby={`${id}-${groupIndex}`} className="py-5 first:pt-0 last:pb-0">
              <div className="flex items-baseline justify-between gap-4">
                <h3 id={`${id}-${groupIndex}`} className={`font-semibold ${group.owner ? '' : 'text-muted'}`}>
                  {name}
                </h3>
                <button
                  type="button"
                  onClick={() => copy(groupIndex)}
                  aria-label={`Скопировать задачи: ${name}`}
                  className={`shrink-0 cursor-pointer rounded-md px-1 text-sm font-medium underline-offset-4 hover:underline ${state && !state.ok ? 'text-danger' : 'text-accent'}`}
                >
                  {state ? (state.ok ? 'Скопировано' : 'Не удалось') : 'Скопировать'}
                </button>
              </div>
              <ul className="mt-1">
                {group.tasks.map((task, taskIndex) => {
                  const quote = quoteOf(task)
                  return (
                    <li key={taskIndex}>
                      {quote ? (
                        <button
                          type="button"
                          onClick={() => setPinned(task)}
                          onMouseEnter={() => setHovered(task)}
                          onMouseLeave={() => setHovered(null)}
                          onFocus={() => setHovered(task)}
                          onBlur={() => setHovered(null)}
                          className={`task-row ${row} cursor-pointer ${active === task ? 'bg-mark' : ''}`}
                        >
                          {body(task, quote)}
                        </button>
                      ) : (
                        <div className={row}>{body(task, undefined)}</div>
                      )}
                    </li>
                  )
                })}
              </ul>
            </section>
          )
        })}
      </div>
      {protocol.tasks.some((task) => quoteOf(task)) && (
        <p className="mt-5 text-sm leading-5 text-muted">
          <span className="hidden lg:inline">Наведите на задачу, чтобы увидеть её слова в тексте встречи.</span>
          <span className="lg:hidden">Нажмите на задачу, чтобы увидеть её слова из встречи.</span>
        </p>
      )}
      <p role="status" className="sr-only">
        {copied && (copied.ok ? `Задачи скопированы: ${groups[copied.group]?.owner ?? NO_OWNER_TITLE}` : 'Не удалось скопировать задачи')}
      </p>
    </>
  )
}

/** Правая панель: лист протокола во всех его состояниях. */
export function ProtocolSheet({ view, actions, headingRef, showQuotes, onQuote }: Props) {
  if (view.kind === 'failure' || view.kind === 'not_a_meeting') {
    const title = view.kind === 'failure' ? 'Не получилось составить протокол' : 'Это не похоже на текст встречи'
    const message =
      view.kind === 'failure'
        ? view.message
        : 'Протокол составляется по расшифровке или заметкам встречи. Если это всё-таки встреча, обработайте текст как есть.'
    return (
      <div role="alert" className="flex flex-col items-start gap-3">
        <h2 ref={headingRef} tabIndex={-1} className="font-serif text-[1.375rem] leading-7 font-bold outline-none">
          {title}
        </h2>
        <p className="max-w-[58ch] leading-6 text-muted">{message}</p>
        <div className="mt-2 flex flex-wrap gap-2">{actions}</div>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-10" aria-busy={view.kind === 'loading'}>
      <Section title="Резюме встречи" titleRef={headingRef}>
        {view.kind === 'protocol' && <p className="max-w-[60ch] font-serif text-[1.0625rem] leading-[1.65] sm:text-[1.1875rem]">{view.protocol.summary}</p>}
        {view.kind === 'loading' &&
          (view.summary ? (
            <p className="max-w-[60ch] font-serif text-[1.0625rem] leading-[1.65] sm:text-[1.1875rem]">
              {view.summary}
              <span aria-hidden className="caret" />
            </p>
          ) : (
            <Skeleton widths={['96%', '88%', '62%']} />
          ))}
        {view.kind === 'empty' && <p className="max-w-[52ch] leading-6 text-muted">Здесь появится короткое резюме: что обсудили и о чём договорились.</p>}
      </Section>
      <Section title="Задачи">
        {view.kind === 'protocol' && <Tasks protocol={view.protocol} source={showQuotes ? view.source : null} onQuote={onQuote} />}
        {view.kind === 'loading' && <Skeleton widths={['70%', '82%', '54%']} />}
        {view.kind === 'empty' && (
          <p className="max-w-[52ch] leading-6 text-muted">
            Здесь появится список задач. Ответственный и срок будут только там, где их назвали на встрече.
          </p>
        )}
      </Section>
      {view.kind === 'protocol' && view.protocol.tasks.some(isDated) && (
        <Section title="Календарь">
          <DeadlineCalendar tasks={view.protocol.tasks} today={view.today} />
        </Section>
      )}
      {view.kind === 'loading' && (
        <p role="status" className="text-sm text-muted">
          Читаю встречу и составляю протокол…
        </p>
      )}
      {actions && view.kind === 'protocol' && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  )
}
