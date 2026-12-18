import { checkText, MAX_TEXT_LENGTH, type ErrorCode, type ErrorResponse, type Protocol, type StreamEvent, type SummarizeResponse } from '../shared/contract'
import { isDay } from '../shared/days'
import { readBodyLimited } from './body'
import { ModelBadOutputError } from './deepseek'

/** Символ UTF-8 занимает до 4 байт; остальное в теле запроса — токен и служебные поля. */
const MAX_BODY_BYTES = MAX_TEXT_LENGTH * 4 + 8192

/** Всё, что обработчик берёт из внешнего мира. В тестах подменяется, сети не нужно. */
export interface Services {
  /** false, если клиент превысил лимит запросов. */
  allowRequest(clientKey: string): Promise<boolean>
  verifyCaptcha(token: string, remoteIp: string | null, signal: AbortSignal): Promise<boolean>
  looksLikeMeeting(text: string, signal: AbortSignal): Promise<boolean>
  /** onSummary получает куски резюме по мере ответа модели. */
  generateProtocol(text: string, today: string, signal: AbortSignal, onSummary: (delta: string) => void): Promise<Protocol>
  keepStatedDetails(text: string, protocol: Protocol, signal: AbortSignal): Promise<Protocol>
  /** Сегодняшний день на сервере: запасной, если страница не прислала свой. */
  today(): string
  /** Куда писать о сбоях вспомогательных сервисов, из-за которых шаг был пропущен. */
  warn(message: string, error: unknown): void
  /** Работа, которая продолжается после того, как ответ начал уходить клиенту. */
  background(work: Promise<unknown>): void
}

const STATUS: Record<ErrorCode, number> = {
  bad_request: 400,
  empty_text: 400,
  text_too_long: 413,
  captcha_failed: 403,
  rate_limited: 429,
  model_unavailable: 502,
  model_bad_output: 502,
}

function json(body: SummarizeResponse | ErrorResponse, status = 200): Response {
  return Response.json(body, { status, headers: { 'cache-control': 'no-store' } })
}

function fail(code: ErrorCode): Response {
  return json({ error: { code } }, STATUS[code])
}

interface ParsedRequest {
  text: string
  turnstileToken: string
  skipMeetingCheck: boolean
  /** День пользователя, если он прислан и похож на день. */
  today: string | null
}

function parseRequest(raw: string): ParsedRequest | null {
  let data: unknown
  try {
    data = JSON.parse(raw)
  } catch {
    return null
  }
  if (typeof data !== 'object' || data === null) return null
  const { text, turnstileToken, skipMeetingCheck, today } = data as Record<string, unknown>
  if (typeof text !== 'string' || typeof turnstileToken !== 'string') return null
  return { text, turnstileToken, skipMeetingCheck: skipMeetingCheck === true, today: isDay(today) ? today : null }
}

export async function handleSummarize(request: Request, services: Services): Promise<Response> {
  if (request.method !== 'POST') {
    return new Response(null, { status: 405, headers: { allow: 'POST' } })
  }

  const raw = await readBodyLimited(request, MAX_BODY_BYTES)
  if (raw === null) return fail('text_too_long')
  const input = parseRequest(raw)
  if (!input) return fail('bad_request')
  const problem = checkText(input.text)
  if (problem) return fail(problem)

  const remoteIp = request.headers.get('cf-connecting-ip')
  if (!(await services.allowRequest(remoteIp ?? 'unknown'))) return fail('rate_limited')
  if (!(await services.verifyCaptcha(input.turnstileToken, remoteIp, request.signal))) return fail('captcha_failed')

  // Фильтр и сверка — помощники. Если Jev недоступен, работаем без него, а не отказываем пользователю.
  if (!input.skipMeetingCheck) {
    try {
      if (!(await services.looksLikeMeeting(input.text, request.signal))) return json({ kind: 'not_a_meeting' })
    } catch (error) {
      services.warn('meeting check skipped', error)
    }
  }

  // Дальше ответ идёт потоком: резюме печатается на странице, пока модель пишет остальное.
  const encoder = new TextEncoder()
  const { readable, writable } = new TransformStream<Uint8Array, Uint8Array>()
  const writer = writable.getWriter()
  // Клиент мог уйти: запись в закрытый поток не должна ронять обработку.
  const send = (event: StreamEvent) => writer.write(encoder.encode(`data: ${JSON.stringify(event)}\n\n`)).catch(() => {})

  const work = async () => {
    let protocol: Protocol
    try {
      protocol = await services.generateProtocol(input.text, input.today ?? services.today(), request.signal, (delta) => void send({ type: 'summary', delta }))
    } catch (error) {
      services.warn('protocol generation failed', error)
      await send({ type: 'error', code: error instanceof ModelBadOutputError ? 'model_bad_output' : 'model_unavailable' })
      return
    }
    try {
      protocol = await services.keepStatedDetails(input.text, protocol, request.signal)
    } catch (error) {
      services.warn('details check skipped', error)
    }
    await send({ type: 'protocol', protocol })
  }
  services.background(work().finally(() => writer.close().catch(() => {})))

  return new Response(readable, {
    headers: { 'content-type': 'text/event-stream; charset=utf-8', 'cache-control': 'no-store' },
  })
}
