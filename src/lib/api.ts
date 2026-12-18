import type { ErrorCode, ErrorResponse, Protocol, SummarizeRequest, SummarizeResponse } from '../../shared/contract'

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

/** Отправляет текст встречи на сервер и сводит любой исход к одному из четырёх. Не бросает исключений. */
export async function requestProtocol(
  request: SummarizeRequest,
  signal: AbortSignal,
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

  let body: unknown
  try {
    body = await response.json()
  } catch {
    return signal.aborted ? { kind: 'cancelled' } : { kind: 'failure', code: 'server' }
  }

  if (!response.ok) {
    const code = (body as Partial<ErrorResponse> | null)?.error?.code
    return { kind: 'failure', code: code && KNOWN_CODES.includes(code) ? code : 'server' }
  }

  const result = body as SummarizeResponse
  if (result?.kind === 'not_a_meeting') return { kind: 'not_a_meeting' }
  if (result?.kind === 'protocol' && typeof result.protocol?.summary === 'string' && Array.isArray(result.protocol.tasks)) {
    return { kind: 'protocol', protocol: result.protocol }
  }
  return { kind: 'failure', code: 'server' }
}
