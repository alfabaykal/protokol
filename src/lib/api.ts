import type { ErrorCode, ErrorResponse, Protocol, StreamEvent, SummarizeRequest, SummarizeResponse } from '../../shared/contract'

/** Что не получилось: код сервера либо сбой по дороге к нему. */
export type FailureCode = ErrorCode | 'network' | 'server'

export type Outcome =
  | { kind: 'protocol'; protocol: Protocol }
  | { kind: 'not_a_meeting' }
  | { kind: 'failure'; code: FailureCode }
  | { kind: 'cancelled' }

const KNOWN_CODES: readonly ErrorCode[] = [
  'bad_request',
  'empty_text',
  'text_too_long',
  'captcha_failed',
  'rate_limited',
  'model_unavailable',
  'model_bad_output',
]

const isErrorCode = (code: unknown): code is ErrorCode => KNOWN_CODES.includes(code as ErrorCode)

const isProtocol = (value: unknown): value is Protocol =>
  typeof value === 'object' && value !== null && typeof (value as Protocol).summary === 'string' && Array.isArray((value as Protocol).tasks)

/** Читает поток событий до итогового: протокола или ошибки. Куски резюме по дороге отдаёт в onSummary. */
async function readStream(body: ReadableStream<Uint8Array>, onSummary: (delta: string) => void): Promise<Outcome> {
  const reader = body.getReader()
  const decoder = new TextDecoder()
  let pending = ''
  for (;;) {
    const { value, done } = await reader.read()
    if (done) return { kind: 'failure', code: 'server' }
    pending += decoder.decode(value, { stream: true })
    const blocks = pending.split('\n\n')
    pending = blocks.pop() ?? ''
    for (const block of blocks) {
      if (!block.startsWith('data:')) continue
      let event: StreamEvent
      try {
        event = JSON.parse(block.slice(5))
      } catch {
        return { kind: 'failure', code: 'server' }
      }
      if (event.type === 'summary' && typeof event.delta === 'string') onSummary(event.delta)
      else if (event.type === 'protocol') return isProtocol(event.protocol) ? { kind: 'protocol', protocol: event.protocol } : { kind: 'failure', code: 'server' }
      else if (event.type === 'error') return { kind: 'failure', code: isErrorCode(event.code) ? event.code : 'server' }
    }
  }
}

/**
 * Отправляет текст встречи на сервер и сводит любой исход к одному из четырёх. Не бросает исключений.
 * Пока модель пишет, onSummary получает резюме по кускам.
 */
export async function requestProtocol(
  request: SummarizeRequest,
  signal: AbortSignal,
  onSummary: (delta: string) => void = () => {},
  fetchImpl: typeof fetch = fetch,
): Promise<Outcome> {
  let response: Response
  try {
    response = await fetchImpl('/api/summarize', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(request),
      signal,
    })
  } catch {
    return signal.aborted ? { kind: 'cancelled' } : { kind: 'failure', code: 'network' }
  }

  try {
    if (response.ok && response.body && response.headers.get('content-type')?.includes('text/event-stream')) {
      return await readStream(response.body, onSummary)
    }
    const body: unknown = await response.json()
    if (!response.ok) {
      const code = (body as Partial<ErrorResponse> | null)?.error?.code
      return { kind: 'failure', code: isErrorCode(code) ? code : 'server' }
    }
    return (body as SummarizeResponse | null)?.kind === 'not_a_meeting' ? { kind: 'not_a_meeting' } : { kind: 'failure', code: 'server' }
  } catch {
    return signal.aborted ? { kind: 'cancelled' } : { kind: 'failure', code: 'server' }
  }
}
