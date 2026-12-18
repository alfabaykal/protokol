import { describe, expect, it } from 'vitest'
import { requestProtocol } from '../../src/lib/api'

const request = { text: 'Аня подготовит макет.', turnstileToken: 'token' }
const never = new AbortController().signal
const answering = (response: Response) => (async () => response) as typeof fetch
const protocol = { summary: 'Итог.', tasks: [{ title: 'Подготовить макет', owner: 'Аня' }] }

describe('requestProtocol', () => {
  it('posts the text and the token as JSON', async () => {
    let seen: { url: string; init?: RequestInit } | undefined
    const fetchImpl = (async (url: RequestInfo | URL, init?: RequestInit) => {
      seen = { url: String(url), init }
      return Response.json({ kind: 'protocol', protocol })
    }) as typeof fetch
    await requestProtocol({ ...request, skipMeetingCheck: true }, never, fetchImpl)

    expect(seen?.url).toBe('/api/summarize')
    expect(seen?.init?.method).toBe('POST')
    expect(JSON.parse(String(seen?.init?.body))).toEqual({ ...request, skipMeetingCheck: true })
  })

  it('returns the protocol', async () => {
    const outcome = await requestProtocol(request, never, answering(Response.json({ kind: 'protocol', protocol })))
    expect(outcome).toEqual({ kind: 'protocol', protocol })
  })

  it('reports a text that does not look like a meeting', async () => {
    const outcome = await requestProtocol(request, never, answering(Response.json({ kind: 'not_a_meeting' })))
    expect(outcome).toEqual({ kind: 'not_a_meeting' })
  })

  it('passes on the error code the server gave', async () => {
    const response = Response.json({ error: { code: 'rate_limited' } }, { status: 429 })
    expect(await requestProtocol(request, never, answering(response))).toEqual({ kind: 'failure', code: 'rate_limited' })
  })

  it.each([
    ['an error with an unknown code', Response.json({ error: { code: 'teapot' } }, { status: 418 })],
    ['an error page that is not JSON', new Response('<html>Bad gateway</html>', { status: 502 })],
    ['a success that is not a protocol', Response.json({ kind: 'protocol', protocol: { summary: 5 } })],
    ['a success of an unknown kind', Response.json({ hello: 'world' })],
  ])('reports a server failure for %s', async (_name, response) => {
    expect(await requestProtocol(request, never, answering(response))).toEqual({ kind: 'failure', code: 'server' })
  })

  it('reports a network failure when the request does not get through', async () => {
    const offline = (async () => {
      throw new TypeError('Failed to fetch')
    }) as typeof fetch
    expect(await requestProtocol(request, never, offline)).toEqual({ kind: 'failure', code: 'network' })
  })

  it('reports a cancellation, not an error, when the user stopped the request', async () => {
    const controller = new AbortController()
    const hanging = ((_url: RequestInfo | URL, init?: RequestInit) =>
      new Promise((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')))
      })) as typeof fetch
    const pending = requestProtocol(request, controller.signal, hanging)
    controller.abort()
    expect(await pending).toEqual({ kind: 'cancelled' })
  })
})
