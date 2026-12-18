import { useEffect, useState, type ReactNode, type Ref } from 'react'
import type { Protocol } from '../../../shared/contract'
import { afterOwner, NO_TASKS_MESSAGE, ownerMarkdown } from '@/lib/format'

export type SheetView =
  | { kind: 'empty' }
  | { kind: 'loading' }
  | { kind: 'protocol'; protocol: Protocol }
  | { kind: 'not_a_meeting' }
  | { kind: 'failure'; message: string }

interface Props {
  view: SheetView
  /** Кнопки под содержимым листа: «Скопировать», «Повторить», «Всё равно обработать». */
  actions?: ReactNode
  headingRef: Ref<HTMLHeadingElement>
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

/** Что случилось с последним копированием задач одного человека. */
type OwnerCopy = { owner: string; ok: boolean } | null

function Tasks({ protocol }: { protocol: Protocol }) {
  const [copied, setCopied] = useState<OwnerCopy>(null)

  useEffect(() => {
    if (!copied) return
    const timer = setTimeout(() => setCopied(null), 2500)
    return () => clearTimeout(timer)
  }, [copied])

  if (protocol.tasks.length === 0) {
    return <p className="text-muted">{NO_TASKS_MESSAGE}</p>
  }

  const copyOwner = async (owner: string) => {
    try {
      await navigator.clipboard.writeText(ownerMarkdown(owner, protocol.tasks))
      setCopied({ owner, ok: true })
    } catch {
      setCopied({ owner, ok: false })
    }
  }

  const deadline = (value: string | undefined) => value && <span className="mt-0.5 block text-sm leading-5 text-muted">Срок: {value}</span>

  return (
    <>
      <ul className="divide-y divide-line">
        {protocol.tasks.map((task, index) => {
          const owner = task.owner
          if (!owner) {
            return (
              <li key={index} className="py-3 leading-6">
                {task.title}
                {deadline(task.deadline)}
              </li>
            )
          }
          const mine = copied?.owner === owner
          return (
            <li key={index}>
              <button
                type="button"
                onClick={() => copyOwner(owner)}
                title={`Скопировать задачи: ${owner}`}
                className={`-mx-3 flex w-[calc(100%+1.5rem)] cursor-pointer items-start justify-between gap-4 rounded-lg px-3 py-3 text-left leading-6 transition-colors hover:bg-field ${mine ? 'bg-field' : ''}`}
              >
                <span>
                  <span className="font-semibold">{owner}</span> — {afterOwner(task.title)}
                  {deadline(task.deadline)}
                </span>
                {mine && (
                  <span aria-hidden className={`shrink-0 text-sm ${copied.ok ? 'text-accent' : 'text-danger'}`}>
                    {copied.ok ? 'Скопировано' : 'Не удалось'}
                  </span>
                )}
              </button>
            </li>
          )
        })}
      </ul>
      {protocol.tasks.some((task) => task.owner) && (
        <p className="mt-4 text-sm leading-5 text-muted">Нажмите на задачу, чтобы скопировать все задачи этого человека.</p>
      )}
      <p role="status" className="sr-only">
        {copied && (copied.ok ? `Задачи скопированы: ${copied.owner}` : 'Не удалось скопировать задачи')}
      </p>
    </>
  )
}

/** Правая панель: лист протокола во всех его состояниях. */
export function ProtocolSheet({ view, actions, headingRef }: Props) {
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
        {view.kind === 'loading' && <Skeleton widths={['96%', '88%', '62%']} />}
        {view.kind === 'empty' && <p className="max-w-[52ch] leading-6 text-muted">Здесь появится короткое резюме: что обсудили и о чём договорились.</p>}
      </Section>
      <Section title="Задачи">
        {view.kind === 'protocol' && <Tasks protocol={view.protocol} />}
        {view.kind === 'loading' && <Skeleton widths={['70%', '82%', '54%']} />}
        {view.kind === 'empty' && (
          <p className="max-w-[52ch] leading-6 text-muted">
            Здесь появится список задач. Ответственный и срок будут только там, где их назвали на встрече.
          </p>
        )}
      </Section>
      {view.kind === 'loading' && (
        <p role="status" className="text-sm text-muted">
          Читаю встречу и составляю протокол…
        </p>
      )}
      {actions && view.kind === 'protocol' && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  )
}
