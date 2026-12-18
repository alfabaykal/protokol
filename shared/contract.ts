/** Контракт между страницей и сервером. Один файл на обе стороны, чтобы они не разошлись. */

export const MAX_TEXT_LENGTH = 50_000

export interface Task {
  title: string
  /** Есть только если на встрече назвали, кто делает задачу. */
  owner?: string
  /** Есть только если на встрече назвали срок именно этой задачи. */
  deadline?: string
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
}

export type SummarizeResponse = { kind: 'protocol'; protocol: Protocol } | { kind: 'not_a_meeting' }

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
