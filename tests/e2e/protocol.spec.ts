import { readFile } from 'node:fs/promises'
import { test, type Page } from '@playwright/test'
import { MAX_TEXT_LENGTH } from '../../shared/contract'
import { expect, fillAndSubmit, heldResponse, openApp, protocol, sheet, submit, transcript, answer, stream } from './app'

test.describe('пустой ввод', () => {
  for (const [name, value] of [
    ['пустое поле', ''],
    ['только пробелы и переводы строк', '   \n\t  '],
  ] as const) {
    test(`${name}: сообщение показано, запрос не ушёл`, async ({ page }) => {
      const { requests } = await openApp(page)
      await transcript(page).fill(value)
      await page.getByRole('button', { name: 'Составить протокол' }).click()

      await expect(page.getByText('Вставьте текст встречи. Сейчас поле пустое.')).toBeVisible()
      await expect(transcript(page)).toBeFocused()
      await expect(page.getByRole('button', { name: 'Составить протокол' })).toBeVisible()
      expect(requests).toHaveLength(0)
    })
  }

  test('сообщение исчезает, когда пользователь начинает вводить текст', async ({ page }) => {
    await openApp(page)
    await page.getByRole('button', { name: 'Составить протокол' }).click()
    await expect(page.getByText('Вставьте текст встречи. Сейчас поле пустое.')).toBeVisible()
    await transcript(page).fill('Аня')
    await expect(page.getByText('Вставьте текст встречи. Сейчас поле пустое.')).toBeHidden()
  })

  test('текст длиннее лимита: сообщение показано, запрос не ушёл', async ({ page }) => {
    const { requests } = await openApp(page)
    await fillAndSubmit(page, 'а'.repeat(MAX_TEXT_LENGTH + 1))
    await expect(page.getByText(/Текст длиннее 50\s000 символов/)).toBeVisible()
    expect(requests).toHaveLength(0)
  })
})

test.describe('основной сценарий', () => {
  test('пока идёт запрос, виден индикатор загрузки; потом он сменяется результатом', async ({ page }) => {
    const held = heldResponse()
    const { requests } = await openApp(page, held.handler)
    await fillAndSubmit(page)
    await held.requestArrived

    await expect(page.getByRole('status').filter({ hasText: 'Читаю встречу и составляю протокол' })).toBeVisible()
    await expect(sheet(page).locator('[aria-busy="true"]')).toBeVisible()
    await expect(submit(page)).toHaveAttribute('aria-busy', 'true')
    await expect(page.getByRole('button', { name: 'Отменить' })).toBeVisible()

    held.release()
    await expect(sheet(page).getByText(protocol.summary)).toBeVisible()
    await expect(page.getByText('Читаю встречу и составляю протокол')).toBeHidden()
    await expect(page.getByRole('button', { name: 'Отменить' })).toBeHidden()
    expect(requests).toEqual([{ text: 'Договорились выпустить первую версию в пятницу. Аня подготовит макет.', turnstileToken: 'test-token', skipMeetingCheck: false, today: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/) }])
  })

  test('результат показан в двух разделах: резюме встречи и задачи', async ({ page }) => {
    await openApp(page)
    await fillAndSubmit(page)

    await expect(sheet(page).getByRole('heading', { name: 'Резюме встречи' })).toBeVisible()
    await expect(sheet(page).getByRole('heading', { name: 'Задачи' })).toBeVisible()
    await expect(sheet(page).getByText(protocol.summary)).toBeVisible()
    await expect(sheet(page).getByRole('listitem')).toHaveCount(4)
  })

  test('задачи одного человека собраны вместе, даже если их называли в разное время', async ({ page }) => {
    const scattered = {
      summary: protocol.summary,
      tasks: [
        { title: 'Починить загрузку', owner: 'Борис', deadline: 'к четвергу' },
        { title: 'Дорисовать пустые экраны', owner: 'Аня' },
        { title: 'Проверить текст согласия' },
        { title: 'Выкатить стенд', owner: 'Борис' },
        { title: 'Показать макет писем', owner: 'Аня' },
      ],
    }
    await openApp(page, (route) => route.fulfill(answer(scattered)))
    await fillAndSubmit(page)
    const group = (name: string) => sheet(page).getByRole('region', { name, exact: true })

    await expect(sheet(page).getByRole('heading', { level: 3 })).toHaveText(['Борис', 'Аня', 'Без ответственного'])
    await expect(group('Борис').getByRole('listitem')).toHaveText(['Починить загрузкуСрок: к четвергу', 'Выкатить стенд'])
    await expect(group('Аня').getByRole('listitem')).toHaveText(['Дорисовать пустые экраны', 'Показать макет писем'])
    await expect(group('Без ответственного').getByRole('listitem')).toHaveText(['Проверить текст согласия'])
  })

  test('ответственный и срок показаны только у тех задач, где они есть', async ({ page }) => {
    await openApp(page)
    await fillAndSubmit(page)
    const group = (name: string) => sheet(page).getByRole('region', { name, exact: true })

    await expect(group('Аня').getByRole('listitem')).toHaveText(['Подготовить макет'])
    await expect(group('Борис').getByRole('listitem')).toHaveText(['Проверить форму'])
    await expect(group('Сергей').getByRole('listitem')).toHaveText(['Прислать текстыСрок: до среды'])
    await expect(group('Без ответственного').getByRole('listitem')).toHaveText(['Обновить инструкцию'])
    await expect(sheet(page).getByText('Срок:')).toHaveCount(1)
  })

  test('если задач не обсуждали, приложение прямо об этом говорит', async ({ page }) => {
    await openApp(page, (route) =>
      route.fulfill(answer({ summary: 'Обсудили итоги квартала.', tasks: [] })),
    )
    await fillAndSubmit(page, 'Обсудили итоги квартала. Выручка выросла.')

    await expect(sheet(page).getByText('Обсудили итоги квартала.')).toBeVisible()
    await expect(sheet(page).getByRole('heading', { name: 'Задачи' })).toBeVisible()
    await expect(sheet(page).getByText('Задачи на встрече не обсуждали.')).toBeVisible()
    await expect(sheet(page).getByRole('listitem')).toHaveCount(0)
  })

  test('после результата можно обработать другой текст', async ({ page }) => {
    const { requests } = await openApp(page)
    await fillAndSubmit(page)
    await expect(sheet(page).getByText(protocol.summary)).toBeVisible()

    await transcript(page).fill('Вторая встреча. Борис проверит форму.')
    await page.getByRole('button', { name: 'Составить протокол' }).click()
    await expect.poll(() => requests.length).toBe(2)
    expect(requests[1].text).toBe('Вторая встреча. Борис проверит форму.')
  })

  test('Ctrl+Enter в поле запускает обработку', async ({ page }) => {
    const { requests } = await openApp(page)
    await transcript(page).fill('Аня подготовит макет.')
    await transcript(page).press('Control+Enter')
    await expect(sheet(page).getByText(protocol.summary)).toBeVisible()
    expect(requests).toHaveLength(1)
  })
})

test.describe('ошибки', () => {
  for (const [name, respond, message] of [
    ['модель недоступна', stream({ type: 'error', code: 'model_unavailable' }), 'Языковая модель сейчас не отвечает. Текст сохранён, повторите запрос.'],
    ['слишком много запросов', { status: 429, json: { error: { code: 'rate_limited' } } }, 'Слишком много запросов подряд. Подождите минуту и повторите.'],
    ['сервер ответил не JSON', { status: 500, body: '<html>Internal error</html>' }, 'На сервере что-то сломалось. Текст сохранён, повторите запрос.'],
  ] as const) {
    test(`${name}: понятное сообщение, текст сохранён, повтор срабатывает`, async ({ page }) => {
      let failing = true
      const { requests } = await openApp(page, (route) =>
        failing ? route.fulfill(respond) : route.fulfill(answer()),
      )
      const text = 'Договорились выпустить первую версию в пятницу.'
      await fillAndSubmit(page, text)

      await expect(sheet(page).getByRole('heading', { name: 'Не получилось составить протокол' })).toBeVisible()
      await expect(sheet(page).getByText(message)).toBeVisible()
      await expect(transcript(page)).toHaveValue(text)

      failing = false
      await sheet(page).getByRole('button', { name: 'Повторить' }).click()
      await expect(sheet(page).getByText(protocol.summary)).toBeVisible()
      await expect(transcript(page)).toHaveValue(text)
      expect(requests).toHaveLength(2)
      expect(requests[1].text).toBe(text)
    })
  }

  test('нет связи: понятное сообщение и текст на месте', async ({ page }) => {
    await openApp(page, (route) => route.abort('internetdisconnected'))
    await fillAndSubmit(page, 'Аня подготовит макет.')

    await expect(sheet(page).getByText('Нет связи с сервером. Проверьте интернет и повторите запрос. Текст сохранён.')).toBeVisible()
    await expect(transcript(page)).toHaveValue('Аня подготовит макет.')
    await expect(sheet(page).getByRole('button', { name: 'Повторить' })).toBeVisible()
  })

  test('проверка от ботов не загрузилась: сообщение, запрос к серверу не ушёл', async ({ page }) => {
    const { requests } = await openApp(page)
    await page.route('**/challenges.cloudflare.com/**', (route) => route.abort())
    await page.reload()
    await fillAndSubmit(page, 'Аня подготовит макет.')

    await expect(sheet(page).getByText(/Не загрузилась проверка от ботов/)).toBeVisible()
    await expect(transcript(page)).toHaveValue('Аня подготовит макет.')
    expect(requests).toHaveLength(0)
  })
})

test.describe('текст не похож на встречу', () => {
  test('предупреждение, а «Всё равно обработать» отправляет текст в обход проверки', async ({ page }) => {
    const { requests } = await openApp(page, (route, body) =>
      body.skipMeetingCheck
        ? route.fulfill(answer())
        : route.fulfill({ json: { kind: 'not_a_meeting' } }),
    )
    await fillAndSubmit(page, 'Рецепт борща: сварить бульон, добавить свёклу.')

    await expect(sheet(page).getByRole('heading', { name: 'Это не похоже на текст встречи' })).toBeVisible()
    await sheet(page).getByRole('button', { name: 'Всё равно обработать' }).click()

    await expect(sheet(page).getByText(protocol.summary)).toBeVisible()
    expect(requests.map((request) => request.skipMeetingCheck)).toEqual([false, true])
    await expect(transcript(page)).toHaveValue('Рецепт борща: сварить бульон, добавить свёклу.')
  })
})

test.describe('удобство', () => {
  test('отмена прерывает запрос: текст на месте, кнопка снова готова', async ({ page }) => {
    const held = heldResponse()
    await openApp(page, held.handler)
    const aborted = page.waitForEvent('requestfailed', (request) => request.url().endsWith('/api/summarize'))
    await fillAndSubmit(page, 'Аня подготовит макет.')
    await held.requestArrived

    await page.getByRole('button', { name: 'Отменить' }).click()
    await aborted
    held.release()

    await expect(page.getByRole('button', { name: 'Составить протокол' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Отменить' })).toBeHidden()
    await expect(sheet(page).getByText('Здесь появится короткое резюме')).toBeVisible()
    await expect(sheet(page).getByText(protocol.summary)).toBeHidden()
    await expect(transcript(page)).toHaveValue('Аня подготовит макет.')
  })

  test('«Вставить пример» заполняет поле, счётчик показывает длину', async ({ page }) => {
    await openApp(page)
    await expect(page.getByText(/^0 из 50\s000$/)).toBeVisible()
    await page.getByRole('button', { name: 'Вставить пример' }).click()

    await expect(transcript(page)).toHaveValue(/Марина: Коллеги, начнём/)
    const length = (await transcript(page).inputValue()).length
    await expect(page.getByText(new RegExp(`^${length} из 50\\s000$`))).toBeVisible()
  })

  test('черновик переживает перезагрузку страницы', async ({ page }) => {
    await openApp(page)
    await transcript(page).fill('Аня подготовит макет.')
    await page.reload()
    await expect(transcript(page)).toHaveValue('Аня подготовит макет.')
  })

  test('«Скопировать в Markdown» кладёт протокол в буфер обмена', async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write'])
    await openApp(page)
    await fillAndSubmit(page)
    await sheet(page).getByRole('button', { name: 'Скопировать в Markdown' }).click()

    await expect(sheet(page).getByRole('button', { name: 'Скопировано' })).toBeVisible()
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
      '## Резюме встречи\n\nКоманда договорилась выпустить первую версию в пятницу.\n\n## Задачи\n\n**Аня**\n\n- Подготовить макет\n\n**Борис**\n\n- Проверить форму\n\n**Сергей**\n\n- Прислать тексты (срок: до среды)\n\n**Без ответственного**\n\n- Обновить инструкцию\n',
    )
  })

  test('у каждого исполнителя своя кнопка: копирует только его задачи', async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write'])
    await openApp(page)
    await fillAndSubmit(page)
    await sheet(page).getByRole('button', { name: 'Скопировать задачи: Сергей' }).click()

    await expect(sheet(page).getByText('Задачи скопированы: Сергей')).toBeAttached()
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('**Сергей**\n\n- Прислать тексты (срок: до среды)\n')
  })

  test.describe('откуда взята задача', () => {
    const text = 'Договорились выпустить первую версию в пятницу. Аня подготовит макет.'
    const start = text.indexOf('Аня подготовит макет')
    const quoted: typeof protocol = {
      summary: protocol.summary,
      tasks: [{ title: 'Подготовить макет', owner: 'Аня', quote: { start, end: start + 'Аня подготовит макет'.length } }, { title: 'Обновить инструкцию' }],
    }
    const mark = (page: import('@playwright/test').Page) => page.locator('mark')

    test('задача под указателем или в фокусе подсвечивает свои слова в тексте встречи', async ({ page }) => {
      await openApp(page, (route) => route.fulfill(answer(quoted)))
      await fillAndSubmit(page, text)
      await expect(sheet(page).getByText(protocol.summary)).toBeVisible()
      await expect(mark(page)).toHaveCount(0)

      await sheet(page).getByRole('button', { name: /Подготовить макет/ }).focus()
      await expect(mark(page)).toHaveText('Аня подготовит макет')

      await sheet(page).getByRole('button', { name: 'Скопировать задачи: Аня' }).focus()
      await expect(mark(page)).toHaveCount(0)
    })

    test('после правки текста подсветки нет: позиции цитат к нему уже не относятся', async ({ page }) => {
      await openApp(page, (route) => route.fulfill(answer(quoted)))
      await fillAndSubmit(page, text)
      await expect(sheet(page).getByText(protocol.summary)).toBeVisible()
      await transcript(page).fill('Совсем другой текст встречи.')

      await expect(sheet(page).getByRole('button', { name: /Подготовить макет/ })).toHaveCount(0)
      await sheet(page).getByText('Подготовить макет').hover()
      await expect(mark(page)).toHaveCount(0)
    })
  })
})

test.describe('адаптивность', () => {
  for (const [name, width, height] of [
    ['узкий телефон', 320, 640],
    ['планшет', 820, 1180],
    ['сверхширокий монитор', 3440, 1440],
  ] as const) {
    test(`${name}: нет горизонтальной прокрутки, содержимое не шире 1216 px`, async ({ page }) => {
      await page.setViewportSize({ width, height })
      await openApp(page)
      await fillAndSubmit(page)
      await expect(sheet(page).getByText(protocol.summary)).toBeVisible()

      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
      const box = await page.getByRole('main').boundingBox()
      expect(box!.width).toBeLessThanOrEqual(1216)
      expect(box!.x).toBeGreaterThanOrEqual(0)
      expect(box!.x + box!.width).toBeLessThanOrEqual(width)
    })
  }

  test('на телефоне результат после ответа оказывается на экране', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 700 })
    await openApp(page)
    await fillAndSubmit(page)
    await expect(sheet(page).getByRole('heading', { name: 'Резюме встречи' })).toBeInViewport()
    await expect(sheet(page).getByRole('heading', { name: 'Резюме встречи' })).toBeFocused()
  })
})

test.describe('календарь сроков', () => {
  // Пятница, 18 декабря 2026, полдень в Москве: и часы, и пояс заданы тестом, от машины он не зависит.
  test.use({ timezoneId: 'Europe/Moscow' })

  const dated = {
    summary: protocol.summary,
    tasks: [
      { title: 'Проверить форму', owner: 'Борис', deadline: 'к понедельнику', due: '2026-12-21' },
      { title: 'Подготовить макет', owner: 'Аня', deadline: 'до среды', due: '2026-12-23' },
      { title: 'Выкатить стенд', owner: 'Борис', deadline: 'до среды', due: '2026-12-23' },
      { title: 'Обновить инструкцию', deadline: 'к 29 декабря', due: '2026-12-29' },
      { title: 'Собрать отзывы', owner: 'Аня', deadline: 'на следующей неделе' },
      { title: 'Ответить Марине', owner: 'Борис' },
    ],
  }
  const card = (page: Page) => page.getByRole('region', { name: 'Сроки' })
  const calendar = (page: Page) => page.getByRole('dialog', { name: 'Календарь сроков' })
  const days = (page: Page) => calendar(page).locator('time')
  const open = async (page: Page) => {
    await openApp(page, (route) => route.fulfill(answer(dated)))
    await fillAndSubmit(page)
    await card(page).getByRole('button', { name: 'Открыть календарь' }).click()
    await expect(calendar(page)).toBeVisible()
  }

  test.beforeEach(async ({ page }) => {
    await page.clock.setFixedTime(new Date('2026-12-18T09:00:00Z'))
  })

  test('рядом с текстом встречи лежит карточка с ближайшими сроками', async ({ page }) => {
    const { requests } = await openApp(page, (route) => route.fulfill(answer(dated)))
    await fillAndSubmit(page)

    await expect(card(page).getByRole('img')).toHaveAccessibleName('Сроки с 14 декабря по 3 января')
    await expect(card(page).getByRole('listitem')).toHaveText(['пн, 21 декБорис: Проверить форму', 'ср, 23 декАня: Подготовить макет', 'ср, 23 декБорис: Выкатить стенд'])
    await expect(card(page).getByText('И ещё 1 в календаре')).toBeVisible()
    // Полный календарь закрыт, пока его не открыли.
    await expect(calendar(page)).toBeHidden()
    // Сроки считаются от дня пользователя: страница сообщает его серверу.
    expect(requests[0].today).toBe('2026-12-18')
  })

  test('полный календарь: сроки по дням от ближайшего, срок без определённого дня стоит отдельно', async ({ page }) => {
    await open(page)

    await expect(days(page)).toHaveText(['Понедельник, 21 декабря', 'Среда, 23 декабря', 'Вторник, 29 декабря'])
    await expect(calendar(page).getByRole('img')).toHaveAccessibleName('Календарь сроков с 14 декабря по 3 января')
    await expect(calendar(page).locator('[data-day="2026-12-23"]')).toContainText('Аня')
    await expect(calendar(page).locator('[data-day="2026-12-23"]')).toContainText('Борис')
    await expect(calendar(page).getByText('Без точной даты')).toBeVisible()
    await expect(calendar(page).getByText('Собрать отзывы')).toBeVisible()
    // Задача без срока в календарь не попадает.
    await expect(calendar(page).getByText('Ответить Марине')).toHaveCount(0)
  })

  test('календарь закрывается кнопкой и клавишей Escape', async ({ page }) => {
    await open(page)
    await calendar(page).getByRole('button', { name: 'Закрыть' }).click()
    await expect(calendar(page)).toBeHidden()

    await card(page).getByRole('button', { name: 'Открыть календарь' }).click()
    await expect(calendar(page)).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(calendar(page)).toBeHidden()
  })

  test('фильтр оставляет сроки одного человека', async ({ page }) => {
    await open(page)
    const filter = calendar(page).getByRole('group', { name: 'Чьи сроки показать' })

    await filter.getByRole('button', { name: 'Борис' }).click()
    await expect(filter.getByRole('button', { name: 'Борис' })).toHaveAttribute('aria-pressed', 'true')
    await expect(days(page)).toHaveText(['Понедельник, 21 декабря', 'Среда, 23 декабря'])
    await expect(calendar(page).getByText('Подготовить макет')).toHaveCount(0)
    await expect(calendar(page).getByText('Собрать отзывы')).toHaveCount(0)

    await filter.getByRole('button', { name: 'Без ответственного' }).click()
    await expect(days(page)).toHaveText(['Вторник, 29 декабря'])

    await filter.getByRole('button', { name: 'Все' }).click()
    await expect(days(page)).toHaveCount(3)
  })

  test('файл для календаря содержит сроки выбранного человека', async ({ page }) => {
    await open(page)
    await calendar(page).getByRole('group', { name: 'Чьи сроки показать' }).getByRole('button', { name: 'Борис' }).click()

    const [download] = await Promise.all([page.waitForEvent('download'), calendar(page).getByRole('link', { name: 'Скачать для календаря' }).click()])
    expect(download.suggestedFilename()).toBe('protokol-sroki.ics')
    const file = await readFile(await download.path(), 'utf8')

    expect(file.startsWith('BEGIN:VCALENDAR\r\n')).toBe(true)
    expect(file.match(/BEGIN:VEVENT/g)).toHaveLength(2)
    expect(file).toContain('DTSTART;VALUE=DATE:20261221\r\nDTEND;VALUE=DATE:20261222\r\nSUMMARY:Борис: Проверить форму\r\n')
    expect(file).toContain('DTSTART;VALUE=DATE:20261223\r\nDTEND;VALUE=DATE:20261224\r\nSUMMARY:Борис: Выкатить стенд\r\n')
    expect(file).not.toContain('Аня')
  })

  test('карточки сроков нет, если ни у одной задачи нет срока на определённый день', async ({ page }) => {
    await openApp(page)
    await fillAndSubmit(page)
    await expect(sheet(page).getByText('Срок: до среды')).toBeVisible()
    await expect(card(page)).toHaveCount(0)
  })
})

test.describe('тема', () => {
  const scheme = (page: Page) => page.evaluate(() => getComputedStyle(document.documentElement).colorScheme)
  const pageColor = (page: Page) => page.evaluate(() => getComputedStyle(document.documentElement).backgroundColor)
  const mode = (page: Page, name: string) => page.getByRole('group', { name: 'Тема' }).getByRole('radio', { name })

  test('по умолчанию выбрано «как на устройстве», и страница следует за ним', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'dark' })
    await openApp(page)
    await expect(mode(page, 'Как на устройстве')).toBeChecked()
    const dark = await pageColor(page)

    await page.emulateMedia({ colorScheme: 'light' })
    await expect.poll(() => pageColor(page)).not.toBe(dark)
    expect(await scheme(page)).toBe('light dark')
  })

  test('выбранная тема включается и переживает перезагрузку', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'light' })
    await openApp(page)
    const light = await pageColor(page)

    await mode(page, 'Тёмная').check()
    await expect(mode(page, 'Тёмная')).toBeChecked()
    await expect.poll(() => scheme(page)).toBe('dark')
    await expect.poll(() => pageColor(page)).not.toBe(light)

    await page.reload()
    await expect(mode(page, 'Тёмная')).toBeChecked()
    expect(await scheme(page)).toBe('dark')
  })

  test('светлая тема держится и на тёмном устройстве; «как на устройстве» возвращает выбор системе', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'dark' })
    await openApp(page)
    const dark = await pageColor(page)

    await mode(page, 'Светлая').check()
    await expect.poll(() => scheme(page)).toBe('light')
    await expect.poll(() => pageColor(page)).not.toBe(dark)

    await mode(page, 'Как на устройстве').check()
    await expect.poll(() => scheme(page)).toBe('light dark')
    await expect.poll(() => pageColor(page)).toBe(dark)
    await page.reload()
    await expect(mode(page, 'Как на устройстве')).toBeChecked()
  })

  test('тема переключается с клавиатуры', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'light' })
    await openApp(page)
    await mode(page, 'Как на устройстве').focus()
    await page.keyboard.press('ArrowRight')
    await page.keyboard.press('ArrowRight')
    await expect(mode(page, 'Тёмная')).toBeChecked()
    await expect.poll(() => scheme(page)).toBe('dark')
  })
})
