import { DEFAULT_MODEL, generateProtocol } from './deepseek'
import { keepStatedDetails, looksLikeMeeting } from './jev'
import { handleSummarize, type Services } from './summarize'
import { verifyTurnstile } from './turnstile'

/** Env сгенерирован из cloudflare.config.ts; здесь добавлены необязательные секреты. */
interface AppEnv extends Env {
  /** Какую модель DeepSeek вызывать. */
  DEEPSEEK_MODEL?: string
  /** Без ключа Jev приложение работает без фильтра и сверки. */
  JEV_API_KEY?: string
}

/** Модель отвечает за секунды, на длинной встрече дольше; Jev отвечает за доли секунды. */
const MODEL_TIMEOUT_MS = 60_000
const JEV_TIMEOUT_MS = 5_000
const CAPTCHA_TIMEOUT_MS = 10_000

/** Сигнал, который срабатывает, когда ушёл клиент или истекло время. */
function within(ms: number, signal: AbortSignal): AbortSignal {
  return AbortSignal.any([signal, AbortSignal.timeout(ms)])
}

function createServices(env: AppEnv, ctx: ExecutionContext): Services {
  const jevKey = env.JEV_API_KEY
  return {
    today: () => new Date().toISOString().slice(0, 10),
    allowRequest: async (clientKey) => (await env.RATE_LIMITER.limit({ key: clientKey })).success,
    verifyCaptcha: (token, remoteIp, signal) =>
      verifyTurnstile(token, remoteIp, { secret: env.TURNSTILE_SECRET_KEY, fetch, report: (reason) => console.warn('captcha check failed', reason) }, within(CAPTCHA_TIMEOUT_MS, signal)),
    looksLikeMeeting: async (text, signal) =>
      jevKey ? looksLikeMeeting(text, { apiKey: jevKey, fetch }, within(JEV_TIMEOUT_MS, signal)) : true,
    generateProtocol: (text, today, signal, onSummary) =>
      generateProtocol(
        text,
        today,
        { apiKey: env.DEEPSEEK_API_KEY, model: env.DEEPSEEK_MODEL || DEFAULT_MODEL, fetch },
        within(MODEL_TIMEOUT_MS, signal),
        onSummary,
      ),
    keepStatedDetails: async (text, protocol, signal) =>
      jevKey ? keepStatedDetails(text, protocol, { apiKey: jevKey, fetch }, within(JEV_TIMEOUT_MS, signal)) : protocol,
    // Ошибку пишем строкой: объект Error в журнале Workers теряет текст сообщения.
    warn: (message, error) => console.warn(message, error instanceof Error ? `${error.name}: ${error.message}` : String(error)),
    background: (work) => ctx.waitUntil(work),
  }
}

export default {
  async fetch(request, env, ctx): Promise<Response> {
    if (new URL(request.url).pathname === '/api/summarize') {
      return handleSummarize(request, createServices(env, ctx))
    }
    return new Response(null, { status: 404 })
  },
} satisfies ExportedHandler<AppEnv>
