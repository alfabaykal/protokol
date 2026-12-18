import { describe, expect, it } from 'vitest'
import { verifyTurnstile } from '../../worker/turnstile'
import { fakeFetch, never } from './fake-fetch'

const config = (fetch: typeof globalThis.fetch) => ({ secret: 'secret', fetch })

describe('verifyTurnstile', () => {
  it('sends the secret, the token and the visitor address to siteverify', async () => {
    const { fetch, calls } = fakeFetch(Response.json({ success: true }))
    expect(await verifyTurnstile('token', '203.0.113.7', config(fetch), never)).toBe(true)
    expect(calls[0].url).toBe('https://challenges.cloudflare.com/turnstile/v0/siteverify')
    expect(calls[0].body).toEqual({ secret: 'secret', response: 'token', remoteip: '203.0.113.7' })
  })

  it('refuses when Cloudflare says the token is not valid', async () => {
    const { fetch } = fakeFetch(Response.json({ success: false, 'error-codes': ['timeout-or-duplicate'] }))
    expect(await verifyTurnstile('token', null, config(fetch), never)).toBe(false)
  })

  it('refuses an empty token without calling Cloudflare', async () => {
    const { fetch, calls } = fakeFetch()
    expect(await verifyTurnstile('', null, config(fetch), never)).toBe(false)
    expect(calls).toHaveLength(0)
  })

  it('refuses when the check itself fails', async () => {
    const down = fakeFetch(new TypeError('network down'))
    expect(await verifyTurnstile('token', null, config(down.fetch), never)).toBe(false)
    const broken = fakeFetch(new Response('', { status: 500 }))
    expect(await verifyTurnstile('token', null, config(broken.fetch), never)).toBe(false)
  })
})
