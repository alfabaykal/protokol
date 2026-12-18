import type { ReactNode, Ref } from 'react'
import type { Protocol } from '../../../shared/contract'
import { afterOwner, NO_TASKS_MESSAGE } from '@/lib/format'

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

function Tasks({ protocol }: { protocol: Protocol }) {
  if (protocol.tasks.length === 0) {
    return <p className="text-muted">{NO_TASKS_MESSAGE}</p>
  }
  return (
    <ul className="divide-y divide-line">
      {protocol.tasks.map((task, index) => (
        <li key={index} className="py-3 first:pt-0 last:pb-0">
          <p className="leading-6">
            {task.owner ? (
              <>
                <span className="font-semibold">{task.owner}</span> — {afterOwner(task.title)}
              </>
            ) : (
              task.title
            )}
          </p>
          {task.deadline && <p className="mt-0.5 text-sm leading-5 text-muted">Срок: {task.deadline}</p>}
        </li>
      ))}
    </ul>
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
    <div className="flex flex-col gap-8" aria-busy={view.kind === 'loading'}>
      <Section title="Резюме встречи" titleRef={headingRef}>
        {view.kind === 'protocol' && <p className="max-w-[62ch] font-serif text-lg leading-[1.6]">{view.protocol.summary}</p>}
        {view.kind === 'loading' && <Skeleton widths={['96%', '88%', '62%']} />}
        {view.kind === 'empty' && <p className="max-w-[52ch] leading-6 text-muted">Здесь появится короткое резюме: что обсудили и о чём договорились.</p>}
      </Section>
      <Section title="Задачи">
        {view.kind === 'protocol' && <Tasks protocol={view.protocol} />}
        {view.kind === 'loading' && <Skeleton widths={['70%', '82%', '54%']} />}
        {view.kind === 'empty' && (
          <p className="max-w-[52ch] leading-6 text-muted">
            А здесь будет список задач. Ответственный и срок указаны только там, где их назвали на встрече.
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
