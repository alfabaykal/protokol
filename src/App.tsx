import { useCallback, useEffect, useId, useRef, useState } from 'react'
import { checkText, MAX_TEXT_LENGTH } from '../shared/contract'
import { ProtocolSheet, type SheetView } from '@/components/app/ProtocolSheet'
import { GlassActionButton, GlassButton } from '@/components/liquid-glass'
import { TURNSTILE_SITE_KEY } from '@/config'
import { requestProtocol } from '@/lib/api'
import { loadDraft, saveDraft } from '@/lib/draft'
import { toMarkdown } from '@/lib/format'
import { FAILURE_MESSAGES } from '@/lib/messages'
import { SAMPLE_TRANSCRIPT } from '@/lib/sample'
import { createCaptcha } from '@/lib/turnstile'

const numberFormat = new Intl.NumberFormat('ru-RU')
const isApple = /Mac|iPhone|iPad/.test(navigator.platform)

/** Действие не дошло до результата: кнопка возвращается в исходное состояние. */
class NotCompleted extends Error {}

/** Вторичные кнопки лежат на ровной панели, поэтому стекло тонированное, а не прозрачное. */
const QUIET_BUTTON = 'bg-[#e6eaf4] text-ink dark:bg-[#252c39]'

type CopyState = 'idle' | 'copied' | 'failed'

export default function App() {
  const [text, setText] = useState(loadDraft)
  const [inputError, setInputError] = useState<string | null>(null)
  const [view, setView] = useState<SheetView>({ kind: 'empty' })
  const [copyState, setCopyState] = useState<CopyState>('idle')
  const [buttonReset, setButtonReset] = useState(0)

  const textareaRef = useRef<HTMLTextAreaElement>(null)
  /** Обёртка главной кнопки: сам компонент ссылку на кнопку наружу не отдаёт. */
  const actionRef = useRef<HTMLSpanElement>(null)
  const headingRef = useRef<HTMLHeadingElement>(null)
  const sheetRef = useRef<HTMLElement>(null)
  const captchaRef = useRef<HTMLDivElement>(null)
  const captcha = useRef<ReturnType<typeof createCaptcha>>(null)
  const controller = useRef<AbortController>(null)
  /** Следующий запуск пропускает проверку «похоже ли на встречу»: пользователь попросил обработать всё равно. */
  const skipMeetingCheck = useRef(false)
  const errorId = useId()

  useEffect(() => {
    const instance = createCaptcha(captchaRef.current!, TURNSTILE_SITE_KEY)
    captcha.current = instance
    return () => instance.remove()
  }, [])

  // Результат или ошибка появились: на телефоне они ниже экрана, поэтому подводим к ним и взгляд, и скринридер.
  const revealSheet = useCallback(() => {
    requestAnimationFrame(() => {
      const sheet = sheetRef.current
      if (sheet && sheet.getBoundingClientRect().top > window.innerHeight - 160) {
        const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
        sheet.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' })
      }
      headingRef.current?.focus({ preventScroll: true })
    })
  }, [])

  const changeText = (value: string) => {
    setText(value)
    saveDraft(value)
    if (inputError) setInputError(null)
  }

  /** Весь путь от нажатия до результата. Бросает NotCompleted, если протокол не получен. */
  const run = async () => {
    const skip = skipMeetingCheck.current
    skipMeetingCheck.current = false

    const problem = checkText(text)
    if (problem) {
      setInputError(FAILURE_MESSAGES[problem])
      textareaRef.current?.focus()
      throw new NotCompleted()
    }

    const previous = view
    const abort = new AbortController()
    controller.current = abort
    setInputError(null)
    setCopyState('idle')
    setView({ kind: 'loading' })

    const fail = (message: string): never => {
      setView({ kind: 'failure', message })
      revealSheet()
      throw new NotCompleted()
    }

    try {
      let turnstileToken: string
      try {
        turnstileToken = await captcha.current!.getToken(abort.signal)
      } catch {
        if (abort.signal.aborted) {
          setView(previous)
          throw new NotCompleted()
        }
        return fail(FAILURE_MESSAGES.captcha_unavailable)
      }

      const outcome = await requestProtocol({ text, turnstileToken, skipMeetingCheck: skip }, abort.signal)
      switch (outcome.kind) {
        case 'protocol':
          setView(outcome)
          revealSheet()
          return
        case 'not_a_meeting':
          setView(outcome)
          revealSheet()
          throw new NotCompleted()
        case 'cancelled':
          setView(previous)
          throw new NotCompleted()
        case 'failure':
          if (outcome.code === 'empty_text' || outcome.code === 'text_too_long') {
            setView(previous)
            setInputError(FAILURE_MESSAGES[outcome.code])
            throw new NotCompleted()
          }
          return fail(FAILURE_MESSAGES[outcome.code])
      }
    } finally {
      controller.current = null
    }
  }

  /** Все запуски идут через главную кнопку, чтобы её состояние всегда совпадало с тем, что происходит. */
  const start = (options: { skipMeetingCheck?: boolean } = {}) => {
    skipMeetingCheck.current = options.skipMeetingCheck === true
    actionRef.current?.querySelector('button')?.click()
  }

  const cancel = () => {
    controller.current?.abort()
    setButtonReset((value) => value + 1)
  }

  const copy = async () => {
    if (view.kind !== 'protocol') return
    try {
      await navigator.clipboard.writeText(toMarkdown(view.protocol))
      setCopyState('copied')
    } catch {
      setCopyState('failed')
    }
  }

  useEffect(() => {
    if (copyState === 'idle') return
    const timer = setTimeout(() => setCopyState('idle'), 2500)
    return () => clearTimeout(timer)
  }, [copyState])

  const loading = view.kind === 'loading'
  const overLimit = text.length > MAX_TEXT_LENGTH

  const sheetActions =
    view.kind === 'protocol' ? (
      <GlassButton material="tinted" className={QUIET_BUTTON} onClick={copy}>
        {copyState === 'copied' ? 'Скопировано' : copyState === 'failed' ? 'Не удалось скопировать' : 'Скопировать в Markdown'}
      </GlassButton>
    ) : view.kind === 'failure' ? (
      <GlassButton material="tinted" className={QUIET_BUTTON} onClick={() => start()}>Повторить</GlassButton>
    ) : view.kind === 'not_a_meeting' ? (
      <GlassButton material="tinted" className={QUIET_BUTTON} onClick={() => start({ skipMeetingCheck: true })}>Всё равно обработать</GlassButton>
    ) : undefined

  return (
    <div className="backdrop min-h-dvh">
      <div className="mx-auto flex min-h-dvh max-w-[76rem] flex-col px-4 pb-6 sm:px-6 lg:h-dvh lg:max-h-[60rem] lg:min-h-0 lg:px-8">
        <header className="flex flex-wrap items-baseline gap-x-4 gap-y-1 py-5 lg:py-7">
          <h1 className="font-serif text-[1.75rem] leading-8 font-bold">Протокол</h1>
          <p className="text-muted">Вставьте расшифровку встречи и получите резюме со списком задач.</p>
        </header>

        <main className="grid min-h-0 flex-1 gap-4 lg:grid-cols-2 lg:gap-6">
          <section
            aria-label="Исходный текст"
            className="flex min-h-0 flex-col rounded-3xl border border-line bg-surface/80 p-4 sm:p-5"
          >
            <div className="flex min-h-10 items-center justify-between gap-3">
              <label htmlFor="transcript" className="font-semibold">
                Текст встречи
              </label>
              <GlassButton material="tinted" className={QUIET_BUTTON} onClick={() => changeText(SAMPLE_TRANSCRIPT)} disabled={loading}>
                Вставить пример
              </GlassButton>
            </div>
            <textarea
              id="transcript"
              ref={textareaRef}
              value={text}
              onChange={(event) => changeText(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
                  event.preventDefault()
                  start()
                }
              }}
              aria-invalid={inputError !== null}
              aria-describedby={errorId}
              placeholder="Расшифровка созвона, заметки или переписка: кто что сказал и о чём договорились."
              spellCheck={false}
              className="mt-2 min-h-[38dvh] w-full flex-1 resize-none rounded-2xl border border-line bg-surface p-4 leading-6 placeholder:text-muted/80 focus-visible:outline-offset-0 lg:min-h-0"
            />
            <div className="mt-2 flex min-h-5 items-start justify-between gap-4 text-sm leading-5">
              <p id={errorId} role="alert" className="text-danger">
                {inputError}
              </p>
              <p className={`shrink-0 tabular-nums ${overLimit ? 'font-semibold text-danger' : 'text-muted'}`}>
                {numberFormat.format(text.length)} из {numberFormat.format(MAX_TEXT_LENGTH)}
              </p>
            </div>
            <div className="mt-3 flex flex-wrap items-center justify-end gap-x-3 gap-y-3">
              {!loading && <span className="mr-auto hidden text-sm text-muted sm:inline">{isApple ? '⌘ Enter' : 'Ctrl + Enter'}</span>}
              {loading && (
                <GlassButton size="lg" material="tinted" className={QUIET_BUTTON} onClick={cancel}>
                  Отменить
                </GlassButton>
              )}
              <span ref={actionRef} className="mr-1.5 inline-flex">
                <GlassActionButton
                  size="lg"
                  material="tinted"
                  className="bg-accent text-white"
                  onAction={run}
                  onActionError={(error) => {
                    if (!(error instanceof NotCompleted)) console.error(error)
                  }}
                  pendingLabel="Составляю"
                  successLabel="Готово"
                  resetAfter={1600}
                  resetKey={buttonReset}
                >
                  Составить протокол
                </GlassActionButton>
              </span>
            </div>
            <div ref={captchaRef} className="empty:hidden mt-3" />
          </section>

          <section
            ref={sheetRef}
            aria-label="Протокол"
            className="min-h-0 scroll-mt-4 overflow-y-auto rounded-3xl border border-line bg-surface p-6 sm:p-8 lg:p-10"
          >
            <ProtocolSheet view={view} actions={sheetActions} headingRef={headingRef} />
          </section>
        </main>

        <footer className="pt-4 text-sm text-muted">
          Текст уходит на обработку языковой модели DeepSeek и нигде не сохраняется.
        </footer>
      </div>
    </div>
  )
}
