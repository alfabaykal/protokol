/** Минимум из API Turnstile, который нужен приложению. Документация: developers.cloudflare.com/turnstile */
interface TurnstileApi {
  render(container: HTMLElement, options: Record<string, unknown>): string
  execute(container: HTMLElement | string): void
  reset(widgetId: string): void
  remove(widgetId: string): void
}

declare global {
  interface Window {
    turnstile?: TurnstileApi
  }
}

const SCRIPT_URL = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'

let loading: Promise<TurnstileApi> | undefined

function loadTurnstile(): Promise<TurnstileApi> {
  loading ??= new Promise<TurnstileApi>((resolve, reject) => {
    const script = document.createElement('script')
    script.src = SCRIPT_URL
    script.async = true
    script.onload = () => (window.turnstile ? resolve(window.turnstile) : reject(new Error('Turnstile did not start')))
    script.onerror = () => reject(new Error('Turnstile did not load'))
    document.head.append(script)
  })
  // Неудачную загрузку не запоминаем: следующая попытка пробует заново.
  loading.catch(() => (loading = undefined))
  return loading
}

/**
 * Проверка «не бот» для одного контейнера. Токен одноразовый и живёт пять минут,
 * поэтому перед каждым запросом берём новый.
 */
export function createCaptcha(container: HTMLElement, siteKey: string) {
  let widgetId: string | undefined
  let settle: { resolve(token: string): void; reject(error: Error): void } | undefined

  const finish = (result: { token: string } | { error: Error }) => {
    const waiting = settle
    settle = undefined
    if (!waiting) return
    if ('token' in result) waiting.resolve(result.token)
    else waiting.reject(result.error)
  }

  return {
    async getToken(signal: AbortSignal): Promise<string> {
      const turnstile = await loadTurnstile()
      signal.throwIfAborted()
      return new Promise<string>((resolve, reject) => {
        settle = { resolve, reject }
        signal.addEventListener('abort', () => finish({ error: new DOMException('Aborted', 'AbortError') }), { once: true })
        if (widgetId === undefined) {
          widgetId = turnstile.render(container, {
            sitekey: siteKey,
            execution: 'execute',
            appearance: 'interaction-only',
            language: 'ru',
            callback: (token: string) => finish({ token }),
            'error-callback': () => finish({ error: new Error('Turnstile reported an error') }),
            'timeout-callback': () => finish({ error: new Error('Turnstile challenge timed out') }),
          })
        } else {
          turnstile.reset(widgetId)
        }
        turnstile.execute(container)
      })
    },
    remove() {
      if (widgetId !== undefined) window.turnstile?.remove(widgetId)
      widgetId = undefined
    },
  }
}
