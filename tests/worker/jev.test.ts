import { describe, expect, it } from 'vitest'
import { keepStatedDetails, looksLikeMeeting } from '../../worker/jev'
import { fakeFetch, never } from './fake-fetch'

const answers = (values: Record<string, number>) =>
  Response.json({ answers: Object.fromEntries(Object.entries(values).map(([id, noul]) => [id, { type: 'noul', noul }])) })
const config = (fetch: typeof globalThis.fetch) => ({ apiKey: 'jev-key', fetch })

describe('looksLikeMeeting', () => {
  it('sends the text as state with one yes/no question', async () => {
    const { fetch, calls } = fakeFetch(answers({ meeting: 0.93 }))
    await looksLikeMeeting('Договорились о релизе.', config(fetch), never)

    expect(calls[0].url).toBe('https://api.typesafe.ai/v1/systemone')
    expect(calls[0].headers.authorization).toBe('Bearer jev-key')
    expect(calls[0].body.state).toBe('Договорились о релизе.')
    expect(calls[0].body.questions.meeting.type).toBe('noul')
  })

  it('turns on long context only for a long text', async () => {
    const short = fakeFetch(answers({ meeting: 0.9 }))
    await looksLikeMeeting('а'.repeat(30_000), config(short.fetch), never)
    expect(short.calls[0].headers['typesafe-danger-zone-long-context']).toBeUndefined()

    const long = fakeFetch(answers({ meeting: 0.9 }))
    await looksLikeMeeting('а'.repeat(30_001), config(long.fetch), never)
    expect(long.calls[0].headers['typesafe-danger-zone-long-context']).toBe('true')
  })

  it('says yes for a likely meeting', async () => {
    const { fetch } = fakeFetch(answers({ meeting: 0.93 }))
    expect(await looksLikeMeeting('текст', config(fetch), never)).toBe(true)
  })

  it('says no only when Jev is confident the text is not a meeting', async () => {
    const unsure = fakeFetch(answers({ meeting: 0.4 }))
    expect(await looksLikeMeeting('текст', config(unsure.fetch), never)).toBe(true)
    const confident = fakeFetch(answers({ meeting: 0.04 }))
    expect(await looksLikeMeeting('текст', config(confident.fetch), never)).toBe(false)
  })

  it('throws when Jev answers with an error status', async () => {
    const { fetch } = fakeFetch(new Response('', { status: 500 }))
    await expect(looksLikeMeeting('текст', config(fetch), never)).rejects.toThrow()
  })
})

describe('keepStatedDetails', () => {
  const protocol = {
    summary: 'Итог.',
    tasks: [
      { title: 'Подготовить макет', owner: 'Аня', deadline: 'пятница' },
      { title: 'Прислать тексты', owner: 'Сергей', deadline: 'до среды' },
      { title: 'Разобраться с логами' },
    ],
  }

  it('asks about every owner and deadline, and nothing about a task without them', async () => {
    const { fetch, calls } = fakeFetch(answers({ owner_0: 1, deadline_0: 1, owner_1: 1, deadline_1: 1 }))
    await keepStatedDetails('текст встречи', protocol, config(fetch), never)

    expect(calls[0].body.state).toBe('текст встречи')
    expect(Object.keys(calls[0].body.questions).sort()).toEqual(['deadline_0', 'deadline_1', 'owner_0', 'owner_1'])
    expect(calls[0].body.questions.deadline_0.instructions).toContain('Подготовить макет')
    expect(calls[0].body.questions.deadline_0.instructions).toContain('пятница')
  })

  it('removes a deadline the text does not confirm and keeps everything else', async () => {
    const { fetch } = fakeFetch(answers({ owner_0: 0.98, deadline_0: 0.07, owner_1: 0.95, deadline_1: 0.89 }))
    expect(await keepStatedDetails('текст', protocol, config(fetch), never)).toEqual({
      summary: 'Итог.',
      tasks: [
        { title: 'Подготовить макет', owner: 'Аня' },
        { title: 'Прислать тексты', owner: 'Сергей', deadline: 'до среды' },
        { title: 'Разобраться с логами' },
      ],
    })
  })

  it('removes the calendar day together with a deadline the text does not confirm, and keeps it with a confirmed one', async () => {
    const dated = {
      summary: 'Итог.',
      tasks: [
        { title: 'Подготовить макет', deadline: 'пятница', due: '2026-12-25' },
        { title: 'Прислать тексты', deadline: 'до среды', due: '2026-12-23' },
      ],
    }
    const { fetch } = fakeFetch(answers({ deadline_0: 0.07, deadline_1: 0.89 }))
    expect((await keepStatedDetails('текст', dated, config(fetch), never)).tasks).toEqual([
      { title: 'Подготовить макет' },
      { title: 'Прислать тексты', deadline: 'до среды', due: '2026-12-23' },
    ])
  })

  it('removes an owner the text does not confirm but keeps the task', async () => {
    const { fetch } = fakeFetch(answers({ owner_0: 0.1, deadline_0: 0.9, owner_1: 0.9, deadline_1: 0.9 }))
    const checked = await keepStatedDetails('текст', protocol, config(fetch), never)
    expect(checked.tasks[0]).toEqual({ title: 'Подготовить макет', deadline: 'пятница' })
  })

  it('does not call Jev when there is nothing to check', async () => {
    const { fetch, calls } = fakeFetch()
    const bare = { summary: 'Итог.', tasks: [{ title: 'Разобраться с логами' }] }
    expect(await keepStatedDetails('текст', bare, config(fetch), never)).toEqual(bare)
    expect(calls).toHaveLength(0)
  })

  it('throws when an answer is missing, so the caller can decide what to do', async () => {
    const { fetch } = fakeFetch(answers({ owner_0: 1 }))
    await expect(keepStatedDetails('текст', protocol, config(fetch), never)).rejects.toThrow()
  })
})
