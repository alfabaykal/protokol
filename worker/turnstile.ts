const ENDPOINT = 'https://challenges.cloudflare.com/turnstile/v0/siteverify'

export interface TurnstileConfig {
  secret: string
  fetch: typeof fetch
  /** Причина отказа для журнала: коды ошибок siteverify или статус ответа. */
  report?: (reason: string) => void
}

/** Проверяет токен Turnstile на стороне Cloudflare. Любой сбой проверки считается отказом. */
export async function verifyTurnstile(token: string, remoteIp: string | null, config: TurnstileConfig, signal: AbortSignal): Promise<boolean> {
  // fetch в Workers нельзя вызывать методом объекта, поэтому берём функцию отдельно.
  const send = config.fetch
  if (token.length === 0 || token.length > 2048) return false
  const body: Record<string, string> = { secret: config.secret, response: token }
  if (remoteIp) body.remoteip = remoteIp
  try {
    const response = await send(ENDPOINT, {
      method: 'POST',
      signal,
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    })
    if (!response.ok) {
      config.report?.(`siteverify status ${response.status}`)
      return false
    }
    const result = (await response.json()) as { success?: unknown; 'error-codes'?: unknown }
    if (result.success === true) return true
    config.report?.(`siteverify refused: ${JSON.stringify(result['error-codes'] ?? null)}`)
    return false
  } catch (error) {
    config.report?.(`siteverify unreachable: ${error instanceof Error ? error.name : 'unknown'}`)
    return false
  }
}
