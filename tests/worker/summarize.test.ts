import { describe, expect, it } from 'vitest'
import { MAX_TEXT_LENGTH, type Protocol } from '../../shared/contract'
import { ModelBadOutputError, ModelUnavailableError } from '../../worker/deepseek'
import { handleSummarize, type Services } from '../../worker/summarize'

const protocol: Protocol = { summary: 'Итог.', tasks: [{ title: 'Подготовить макет', owner: 'Аня', deadline: 'пятница' }] }

/** Сервисы, у которых всё хорошо; каждый тест меняет только то, что проверяет. */
function services(overrides: Partial<Services> = {}) {
  const used: string[] = []
  const base: Services = {
    allowRequest: async () => (used.push('limit'), true),
    verifyCaptcha: async () => (used.push('captcha'), true),
    looksLikeMeeting: async () => (used.push('meeting'), true),
    generateProtocol: async () => (used.push('model'), protocol),
    keepStatedDetails: async (_text, value) => (used.push('details'), value),
    warn: () => {},
  }
  return { used, services: { ...base, ...overrides } }
}

function post(body: unknown): Request {
  return new Request('https://protokol.test/api/summarize', {
    method: 'POST',
    headers: { 'cf-connecting-ip': '203.0.113.7' },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  })
}

const valid = { text: 'Аня подготовит макет.', turnstileToken: 'token' }

describe('handleSummarize', () => {
  it('returns the protocol after every step has run in order', async () => {
    const { services: s, used } = services()
    const response = await handleSummarize(post(valid), s)

    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ kind: 'protocol', protocol })
    expect(used).toEqual(['limit', 'captcha', 'meeting', 'model', 'details'])
  })

  it('returns the protocol as checked against the text', async () => {
    const { services: s } = services({
      keepStatedDetails: async (_text, value) => ({ ...value, tasks: [{ title: 'Подготовить макет', owner: 'Аня' }] }),
    })
    const body = (await (await handleSummarize(post(valid), s)).json()) as { protocol: Protocol }
    expect(body.protocol.tasks).toEqual([{ title: 'Подготовить макет', owner: 'Аня' }])
  })

  it.each([
    ['an empty text', { ...valid, text: '' }, 400, 'empty_text'],
    ['a text of spaces only', { ...valid, text: ' \n\t ' }, 400, 'empty_text'],
    ['a text over the limit', { ...valid, text: 'а'.repeat(MAX_TEXT_LENGTH + 1) }, 413, 'text_too_long'],
    ['a body that is not JSON', 'привет', 400, 'bad_request'],
    ['a body without a token', { text: 'текст' }, 400, 'bad_request'],
    ['a text that is not a string', { text: 42, turnstileToken: 'token' }, 400, 'bad_request'],
  ])('refuses %s before spending anything', async (_name, body, status, code) => {
    const { services: s, used } = services()
    const response = await handleSummarize(post(body), s)

    expect(response.status).toBe(status)
    expect(await response.json()).toEqual({ error: { code } })
    expect(used).toEqual([])
  })

  it('refuses a body larger than any allowed text without reading it whole', async () => {
    const { services: s, used } = services()
    const response = await handleSummarize(post('x'.repeat(MAX_TEXT_LENGTH * 4 + 10_000)), s)
    expect(response.status).toBe(413)
    expect(used).toEqual([])
  })

  it('refuses other methods', async () => {
    const { services: s } = services()
    const response = await handleSummarize(new Request('https://protokol.test/api/summarize'), s)
    expect(response.status).toBe(405)
  })

  it('answers 429 over the rate limit and calls nothing paid', async () => {
    const { services: s, used } = services({ allowRequest: async () => false })
    const response = await handleSummarize(post(valid), s)
    expect(response.status).toBe(429)
    expect(await response.json()).toEqual({ error: { code: 'rate_limited' } })
    expect(used).toEqual([])
  })

  it('answers 403 when the captcha fails and does not call the model', async () => {
    const { services: s, used } = services({ verifyCaptcha: async () => false })
    const response = await handleSummarize(post(valid), s)
    expect(response.status).toBe(403)
    expect(await response.json()).toEqual({ error: { code: 'captcha_failed' } })
    expect(used).toEqual(['limit'])
  })

  it('stops before the model when the text does not look like a meeting', async () => {
    const { services: s, used } = services({ looksLikeMeeting: async () => false })
    const response = await handleSummarize(post(valid), s)
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ kind: 'not_a_meeting' })
    expect(used).not.toContain('model')
  })

  it('skips the meeting check when the user asked to process the text anyway', async () => {
    const { services: s, used } = services({ looksLikeMeeting: async () => false })
    const response = await handleSummarize(post({ ...valid, skipMeetingCheck: true }), s)
    expect(await response.json()).toEqual({ kind: 'protocol', protocol })
    expect(used).toEqual(['limit', 'captcha', 'model', 'details'])
  })

  it('still answers when the meeting check is down', async () => {
    const { services: s } = services({ looksLikeMeeting: async () => Promise.reject(new Error('jev down')) })
    expect(await (await handleSummarize(post(valid), s)).json()).toEqual({ kind: 'protocol', protocol })
  })

  it('returns the model answer unchanged when the details check is down', async () => {
    const { services: s } = services({ keepStatedDetails: async () => Promise.reject(new Error('jev down')) })
    expect(await (await handleSummarize(post(valid), s)).json()).toEqual({ kind: 'protocol', protocol })
  })

  it('answers 502 model_unavailable when the model cannot be reached', async () => {
    const { services: s } = services({ generateProtocol: async () => Promise.reject(new ModelUnavailableError('down')) })
    const response = await handleSummarize(post(valid), s)
    expect(response.status).toBe(502)
    expect(await response.json()).toEqual({ error: { code: 'model_unavailable' } })
  })

  it('answers 502 model_bad_output when the model answer cannot be used', async () => {
    const { services: s } = services({ generateProtocol: async () => Promise.reject(new ModelBadOutputError('bad')) })
    const response = await handleSummarize(post(valid), s)
    expect(response.status).toBe(502)
    expect(await response.json()).toEqual({ error: { code: 'model_bad_output' } })
  })

  it('tells caches not to store the answer', async () => {
    const { services: s } = services()
    expect((await handleSummarize(post(valid), s)).headers.get('cache-control')).toBe('no-store')
  })
})
