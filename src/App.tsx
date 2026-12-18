import { useMedia } from '@/lib/use-media'
import { CalendarCard } from '@/components/app/CalendarCard'
import { isDated } from '@/lib/calendar'
import { ThemeSwitch } from '@/components/app/ThemeSwitch'
import { localDay } from '../shared/days'
import { useCallback, useEffect, useId, useRef, useState } from 'react'
import { checkText, MAX_TEXT_LENGTH, type Span } from '../shared/contract'
import { ProtocolSheet, type SheetView } from '@/components/app/ProtocolSheet'
import { TranscriptField } from '@/components/app/TranscriptField'
import { GlassButton } from '@/components/liquid-glass'
import { TURNSTILE_SITE_KEY } from '@/config'
import { requestProtocol } from '@/lib/api'
import { loadDraft, saveDraft } from '@/lib/draft'
import { toMarkdown } from '@/lib/format'
import { FAILURE_MESSAGES } from '@/lib/messages'
import { SAMPLE_TRANSCRIPT } from '@/lib/sample'
import { createCaptcha } from '@/lib/turnstile'

const numberFormat = new Intl.NumberFormat('ru-RU')
const isApple = /Mac|iPhone|iPad/.test(navigator.platform)

/** Действие не дошло до результата: обычный исход, не ошибка программы. */
class NotCompleted extends Error {}

/** Кнопки на листе: тёмное стекло, чтобы не спорить с синей главной кнопкой. */
const SHEET_BUTTON = 'bg-ink text-page'
/** Мелкие действия рядом с полем: текстом, без стекла. */
const TEXT_BUTTON =
  'cursor-pointer rounded-md px-1 py-1 text-[0.9375rem] font-medium text-accent underline-offset-4 hover:underline disabled:cursor-not-allowed disabled:opacity-40 disabled:no-underline'

type CopyState = 'idle' | 'copied' | 'failed'

export default function App() {
  const [text, setText] = useState(loadDraft)
  const [inputError, setInputError] = useState<string | null>(null)
  const [view, setView] = useState<SheetView>({ kind: 'empty' })
  const [copyState, setCopyState] = useState<CopyState>('idle')
  /** Фраза-источник задачи, на которую сейчас смотрит пользователь. */
  const [quote, setQuote] = useState<Span | null>(null)

  const textareaRef = useRef<HTMLTextAreaElement>(null)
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
    // «Завтра» и «до среды» считаются от дня пользователя.
    const today = localDay(new Date())
    const abort = new AbortController()
    controller.current = abort
    setInputError(null)
    setCopyState('idle')
    setQuote(null)
    setView({ kind: 'loading', summary: '' })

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

      // Резюме печатается на листе, пока модель дописывает задачи.
      const onSummary = (delta: string) =>
        setView((current) => (current.kind === 'loading' ? { kind: 'loading', summary: current.summary + delta } : current))
      const outcome = await requestProtocol({ text, turnstileToken, skipMeetingCheck: skip, today }, abort.signal, onSummary)
      switch (outcome.kind) {
        case 'protocol':
          setView({ kind: 'protocol', protocol: outcome.protocol, source: text, today })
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

  /** Единственная точка запуска: кнопка, сочетание клавиш, «Повторить» и «Всё равно обработать». */
  const start = (options: { skipMeetingCheck?: boolean } = {}) => {
    if (controller.current) return
    skipMeetingCheck.current = options.skipMeetingCheck === true
    run().catch((error: unknown) => {
      if (!(error instanceof NotCompleted)) console.error(error)
    })
  }

  const cancel = () => controller.current?.abort()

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
  /** Позиции цитат верны, только пока текст в поле тот же, что ушёл на сервер. */
  const sourceIntact = view.kind === 'protocol' && view.source === text

  const hasCalendar = view.kind === 'protocol' && view.protocol.tasks.some(isDated)

  const desktop = useMedia('(min-width: 64rem)')
  // Сроки лежат рядом с текстом встречи: резюме, задачи и календарь видны на одном экране.
  const calendarCard = view.kind === 'protocol' && hasCalendar && <CalendarCard tasks={view.protocol.tasks} today={view.today} />

  const sheetActions =
    view.kind === 'protocol' ? (
      <GlassButton material="tinted" className={SHEET_BUTTON} onClick={copy}>
        {copyState === 'copied' ? 'Скопировано' : copyState === 'failed' ? 'Не удалось скопировать' : 'Скопировать в Markdown'}
      </GlassButton>
    ) : view.kind === 'failure' ? (
      <GlassButton material="tinted" className={SHEET_BUTTON} onClick={() => start()}>Повторить</GlassButton>
    ) : view.kind === 'not_a_meeting' ? (
      <GlassButton material="tinted" className={SHEET_BUTTON} onClick={() => start({ skipMeetingCheck: true })}>Всё равно обработать</GlassButton>
    ) : undefined

  return (
    <main className="mx-auto grid min-h-dvh max-w-[76rem] gap-x-10 gap-y-8 px-5 py-6 sm:px-8 sm:py-8 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:items-start lg:py-10">
      {/* Лист растёт вниз вместе со страницей, а текст встречи и сроки остаются перед глазами. */}
      <div className="max-lg:contents lg:sticky lg:top-7 lg:-m-3 lg:flex lg:h-[calc(100dvh-3.5rem)] lg:max-h-[63.5rem] lg:p-3 lg:flex-col lg:gap-6 lg:overflow-y-auto">
        <section aria-label="Исходный текст" className="flex flex-1 flex-col">
          <header>
            <div className="flex items-center justify-between gap-4">
              <h1 className="flex min-w-0 items-center gap-3 font-serif text-[clamp(1.75rem,9vw,2.25rem)] leading-none font-bold tracking-[-0.01em]">
                {/* Знак: буква P, собранная из реплики разговора. */}
                <svg aria-hidden viewBox="0 0 32 32" className="size-[1.1em] shrink-0">
                  <rect width="32" height="32" rx="8" className="fill-accent" />
                  <path
                    d="M11.5 25V10.5a3 3 0 0 1 3-3h5a3 3 0 0 1 3 3v4.5a3 3 0 0 1-3 3h-8"
                    fill="none"
                    stroke="white"
                    strokeWidth="2.75"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
                <span lang="en">protokol</span>
              </h1>
              <ThemeSwitch />
            </div>
            <p className="mt-3 max-w-[34ch] text-[1.0625rem] leading-6 text-muted">
              Вставьте расшифровку встречи и получите резюме со списком задач.
            </p>
          </header>

          <div className="mt-7 flex items-baseline justify-between gap-3">
            <label htmlFor="transcript" className="font-semibold">
              Текст встречи
            </label>
            <button type="button" className={TEXT_BUTTON} onClick={() => changeText(SAMPLE_TRANSCRIPT)} disabled={loading}>
              Вставить пример
            </button>
          </div>
          <TranscriptField
            id="transcript"
            textareaRef={textareaRef}
            value={text}
            onChange={changeText}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
                event.preventDefault()
                start()
              }
            }}
            invalid={inputError !== null}
            describedBy={errorId}
            placeholder="Расшифровка созвона, заметки или переписка: кто что сказал и о чём договорились."
            highlight={sourceIntact ? quote : null}
          />
          <div className="mt-2 flex min-h-5 items-start justify-between gap-4 text-sm leading-5">
            <p id={errorId} role="alert" className="text-danger">
              {inputError}
            </p>
            <p className={`shrink-0 tabular-nums ${overLimit ? 'font-semibold text-danger' : 'text-muted'}`}>
              {numberFormat.format(text.length)} из {numberFormat.format(MAX_TEXT_LENGTH)}
            </p>
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-3">
            <GlassButton size="lg" material="tinted" className="bg-accent text-white" onClick={() => start()} aria-busy={loading}>
              {loading ? (
                <span className="inline-flex items-center gap-2.5">
                  Составляю
                  <span aria-hidden className="spinner" />
                </span>
              ) : (
                'Составить протокол'
              )}
            </GlassButton>
            {loading ? (
              <button type="button" className={TEXT_BUTTON} onClick={cancel}>
                Отменить
              </button>
            ) : (
              <span className="hidden text-sm text-muted sm:inline">{isApple ? '⌘ Enter' : 'Ctrl + Enter'}</span>
            )}
          </div>
          <div ref={captchaRef} className="empty:hidden mt-4" />
        </section>
        {desktop && calendarCard}
      </div>

      <section
        ref={sheetRef}
        aria-label="Протокол"
        className="sheet scroll-mt-4 px-6 py-8 sm:px-10 sm:py-10 lg:min-h-[calc(100dvh-5rem)] lg:px-14 lg:py-12"
      >
        <ProtocolSheet view={view} actions={sheetActions} headingRef={headingRef} showQuotes={sourceIntact} onQuote={setQuote} />
      </section>

      {/* В одну колонку сроки идут после протокола. */}
      {!desktop && calendarCard}
    </main>
  )
}
