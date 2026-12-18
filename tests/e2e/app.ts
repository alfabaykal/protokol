import { expect, type Page, type Route } from '@playwright/test'
import type { Protocol, StreamEvent, SummarizeRequest } from '../../shared/contract'

/** Подмена скрипта Turnstile: тесты не ходят в сеть. Токен выдаётся сразу, как просит страница. */
const TURNSTILE_STUB = `
  window.turnstile = {
    render(container, options) { window.__turnstile = options; return 'widget' },
    execute() { queueMicrotask(() => window.__turnstile.callback('test-token')) },
    reset() {},
    remove() {},
  }
`

export const protocol: Protocol = {
  summary: 'Команда договорилась выпустить первую версию в пятницу.',
  tasks: [
    { title: 'Подготовить макет', owner: 'Аня' },
    { title: 'Проверить форму', owner: 'Борис' },
    { title: 'Прислать тексты', owner: 'Сергей', deadline: 'до среды' },
    { title: 'Обновить инструкцию' },
  ],
}

/** Ответ сервера потоком событий, как в бою. */
export const stream = (...events: StreamEvent[]) => ({
  contentType: 'text/event-stream; charset=utf-8',
  body: events.map((event) => `data: ${JSON.stringify(event)}\n\n`).join(''),
})

/** Готовый протокол: резюме кусками и итоговое событие. */
export const answer = (value: Protocol = protocol) =>
  stream({ type: 'summary', delta: value.summary.slice(0, 10) }, { type: 'summary', delta: value.summary.slice(10) }, { type: 'protocol', protocol: value })

type Handler = (route: Route, body: SummarizeRequest) => Promise<void> | void

/** Открывает приложение с подменённым сервером. Возвращает список запросов, которые до него дошли. */
export async function openApp(page: Page, handler: Handler = (route) => route.fulfill(answer())) {
  const requests: SummarizeRequest[] = []
  await page.route('**/challenges.cloudflare.com/**', (route) => route.fulfill({ contentType: 'text/javascript', body: TURNSTILE_STUB }))
  await page.route('**/api/summarize', async (route) => {
    const body = route.request().postDataJSON() as SummarizeRequest
    requests.push(body)
    await handler(route, body)
  })
  await page.goto('/')
  return { requests }
}

export const transcript = (page: Page) => page.getByRole('textbox', { name: 'Текст встречи' })
export const submit = (page: Page) => page.getByRole('button', { name: /Составить протокол|Составляю|Готово/ })
export const sheet = (page: Page) => page.getByRole('region', { name: 'Протокол' })

export async function fillAndSubmit(page: Page, text = 'Договорились выпустить первую версию в пятницу. Аня подготовит макет.') {
  await transcript(page).fill(text)
  await page.getByRole('button', { name: 'Составить протокол' }).click()
}

/** Ответ сервера, который тест отпускает сам: так состояние «идёт запрос» держится сколько нужно, без таймеров. */
export function heldResponse() {
  let release!: () => void
  const released = new Promise<void>((resolve) => (release = resolve))
  let arrived!: () => void
  const requestArrived = new Promise<void>((resolve) => (arrived = resolve))
  const handler: Handler = async (route) => {
    arrived()
    await released
    await route.fulfill(answer()).catch(() => {})
  }
  return { handler, release, requestArrived }
}

export { expect }
