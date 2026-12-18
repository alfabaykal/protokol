import { bindings, defineConfig } from 'cf/config'

export default defineConfig({
  worker: {
    name: 'protokol',
    compatibilityDate: '2026-12-18',
    entrypoint: 'worker/index.ts',
    observability: { enabled: true },
    assets: {
      // Страница — статика; до Worker доходят только запросы к API.
      notFoundHandling: 'single-page-application',
      runWorkerFirst: ['/api/*'],
    },
    env: {
      DEEPSEEK_API_KEY: bindings.secret(),
      TURNSTILE_SECRET_KEY: bindings.secret(),
      // Не больше 10 обработок в минуту с одного адреса.
      RATE_LIMITER: bindings.rateLimit({ namespace: '1001', simple: { limit: 10, period: 60 } }),
    },
  },
})
