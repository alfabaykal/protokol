const ENDPOINT = 'https://challenges.cloudflare.com/turnstile/v0/siteverify'

export interface TurnstileConfig {
  secret: string
  fetch: typeof fetch
}

/** Проверяет токен Turnstile на стороне Cloudflare. Любой сбой проверки считается отказом. */
export async function verifyTurnstile(token: string, remoteIp: string | null, config: TurnstileConfig, signal: AbortSignal): Promise<boolean> {
  if (token.length === 0 || token.length > 2048) return false
  const body: Record<string, string> = { secret: config.secret, response: token }
  if (remoteIp) body.remoteip = remoteIp
  try {
    const response = await config.fetch(ENDPOINT, {
      method: 'POST',
      signal,
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    })
    if (!response.ok) return false
    const result = (await response.json()) as { success?: unknown }
    return result.success === true
  } catch {
    return false
  }
}
