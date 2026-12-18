import { describe, expect, it } from 'vitest'
import { requestProtocol } from '../../src/lib/api'

const request = { text: 'Аня подготовит макет.', turnstileToken: 'token' }
const never = new AbortController().signal
const answering = (response: Response) => (async () => response) as typeof fetch
const protocol = { summary: 'Итог.', tasks: [{ title: 'Подготовить макет', owner: 'Аня' }] }

/** Поток событий, как его отдаёт сервер. */
const stream = (...events: unknown[]) =>
  new Response(events.map((event) => `data: ${JSON.stringify(event)}\n\n`).join(''), { headers: { 'content-type': 'text/event-stream; charset=utf-8' } })
const done = () => stream({ type: 'protocol', protocol })
const silent = () => {}

describe('requestProtocol', () => {
  it('posts the text and the token as JSON', async () => {
    let seen: { url: string; init?: RequestInit } | undefined
    const fetchImpl = (async (url: RequestInfo | URL, init?: RequestInit) => {
      seen = { url: String(url), init }
      return done()
    }) as typeof fetch
    await requestProtocol({ ...request, skipMeetingCheck: true }, never, silent, fetchImpl)

    expect(seen?.url).toBe('/api/summarize')
    expect(seen?.init?.method).toBe('POST')
    expect(JSON.parse(String(seen?.init?.body))).toEqual({ ...request, skipMeetingCheck: true })
  })

  it('returns the protocol', async () => {
    const outcome = await requestProtocol(request, never, silent, answering(done()))
    expect(outcome).toEqual({ kind: 'protocol', protocol })
  })

  it('passes the summary on piece by piece before the protocol is ready', async () => {
    const pieces: string[] = []
    const response = stream({ type: 'summary', delta: 'Ит' }, { type: 'summary', delta: 'ог.' }, { type: 'protocol', protocol })
    const outcome = await requestProtocol(request, never, (delta) => pieces.push(delta), answering(response))
    expect(pieces).toEqual(['Ит', 'ог.'])
    expect(outcome).toEqual({ kind: 'protocol', protocol })
  })

  it('reports the error the model step ended with', async () => {
    const response = stream({ type: 'summary', delta: 'Ит' }, { type: 'error', code: 'model_unavailable' })
    expect(await requestProtocol(request, never, silent, answering(response))).toEqual({ kind: 'failure', code: 'model_unavailable' })
  })

  it('reports a server failure when the stream ends without a protocol', async () => {
    const response = stream({ type: 'summary', delta: 'Ит' })
    expect(await requestProtocol(request, never, silent, answering(response))).toEqual({ kind: 'failure', code: 'server' })
  })

  it('reports a text that does not look like a meeting', async () => {
    const outcome = await requestProtocol(request, never, silent, answering(Response.json({ kind: 'not_a_meeting' })))
    expect(outcome).toEqual({ kind: 'not_a_meeting' })
  })

  it('passes on the error code the server gave', async () => {
    const response = Response.json({ error: { code: 'rate_limited' } }, { status: 429 })
    expect(await requestProtocol(request, never, silent, answering(response))).toEqual({ kind: 'failure', code: 'rate_limited' })
  })

  it.each([
    ['an error with an unknown code', Response.json({ error: { code: 'teapot' } }, { status: 418 })],
    ['an error page that is not JSON', new Response('<html>Bad gateway</html>', { status: 502 })],
    ['a stream whose protocol is malformed', stream({ type: 'protocol', protocol: { summary: 5 } })],
    ['a success of an unknown kind', Response.json({ hello: 'world' })],
  ])('reports a server failure for %s', async (_name, response) => {
    expect(await requestProtocol(request, never, silent, answering(response))).toEqual({ kind: 'failure', code: 'server' })
  })

  it('reports a network failure when the request does not get through', async () => {
    const offline = (async () => {
      throw new TypeError('Failed to fetch')
    }) as typeof fetch
    expect(await requestProtocol(request, never, silent, offline)).toEqual({ kind: 'failure', code: 'network' })
  })

  it('reports a cancellation, not an error, when the user stopped the request', async () => {
    const controller = new AbortController()
    const hanging = ((_url: RequestInfo | URL, init?: RequestInit) =>
      new Promise((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')))
      })) as typeof fetch
    const pending = requestProtocol(request, controller.signal, silent, hanging)
    controller.abort()
    expect(await pending).toEqual({ kind: 'cancelled' })
  })
})
