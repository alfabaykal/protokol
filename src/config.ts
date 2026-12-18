/**
 * Публичный ключ виджета Turnstile. В разработке — тестовый ключ из документации Cloudflare,
 * с которым проверка всегда проходит; в сборке для деплоя — ключ настоящего виджета.
 */
export const TURNSTILE_SITE_KEY = import.meta.env.PROD ? '0x4AAAAAAG1tSDuWQ7tU1IdG' : '1x00000000000000000000BB'
