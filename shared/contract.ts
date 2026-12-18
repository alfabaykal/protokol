/** Контракт между страницей и сервером. Один файл на обе стороны, чтобы они не разошлись. */

export const MAX_TEXT_LENGTH = 50_000

export interface Task {
  title: string
  /** Есть только если на встрече назвали, кто делает задачу. */
  owner?: string
  /** Есть только если на встрече назвали срок именно этой задачи. */
  deadline?: string
  /** Календарный день срока, например 2026-12-23. Есть, только если срок указывает на один определённый день. */
  due?: string
  /** Где в тексте встречи сказано об этой задаче: позиции в отправленном тексте. Есть, только если фраза там нашлась. */
  quote?: Span
}

/** Отрезок текста: от start включительно до end не включая, в единицах строки JavaScript. */
export interface Span {
  start: number
  end: number
}

export interface Protocol {
  summary: string
  /** Пустой список означает, что задач на встрече не обсуждали. */
  tasks: Task[]
}

export interface SummarizeRequest {
  text: string
  turnstileToken: string
  /** Пользователь увидел предупреждение «не похоже на встречу» и попросил обработать всё равно. */
  skipMeetingCheck?: boolean
  /** День у пользователя, например 2026-12-18: от него считаются «завтра» и «до среды». */
  today?: string
}

/** Ответ без протокола приходит обычным JSON. Протокол приходит потоком событий, см. StreamEvent. */
export type SummarizeResponse = { kind: 'not_a_meeting' }

/**
 * События потока (text/event-stream). Резюме приходит кусками по мере ответа модели,
 * в конце одно событие с готовым протоколом или с ошибкой.
 */
export type StreamEvent =
  | { type: 'summary'; delta: string }
  | { type: 'protocol'; protocol: Protocol }
  | { type: 'error'; code: ErrorCode }

export type ErrorCode =
  | 'bad_request'
  | 'empty_text'
  | 'text_too_long'
  | 'captcha_failed'
  | 'rate_limited'
  | 'model_unavailable'
  | 'model_bad_output'

export interface ErrorResponse {
  error: { code: ErrorCode }
}

export type TextProblem = 'empty_text' | 'text_too_long'

/** Одна и та же проверка в браузере (до запроса) и на сервере (граница доверия). */
export function checkText(text: string): TextProblem | null {
  if (text.trim().length === 0) return 'empty_text'
  if (text.length > MAX_TEXT_LENGTH) return 'text_too_long'
  return null
}
