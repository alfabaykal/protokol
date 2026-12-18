import { describe, expect, it } from 'vitest'
import { parseProtocol } from '../../worker/protocol'

const TEXT = 'Сергей: Тексты пришлю до среды. Аня подготовит макет.'

describe('parseProtocol', () => {
  it('reads a summary and tasks with owner and deadline', () => {
    const raw = JSON.stringify({
      summary: ' Договорились о релизе. ',
      tasks: [{ title: 'Прислать тексты', owner: 'Сергей', deadline: 'до среды' }],
    })
    expect(parseProtocol(raw, TEXT)).toEqual({
      summary: 'Договорились о релизе.',
      tasks: [{ title: 'Прислать тексты', owner: 'Сергей', deadline: 'до среды' }],
    })
  })

  it('leaves out owner and deadline when the model gives null, an empty string or a non-string', () => {
    const raw = JSON.stringify({
      summary: 'Итог.',
      tasks: [
        { title: 'Подготовить макет', owner: null, deadline: null },
        { title: 'Проверить форму', owner: '  ', deadline: 42 },
      ],
    })
    expect(parseProtocol(raw, TEXT)?.tasks).toEqual([{ title: 'Подготовить макет' }, { title: 'Проверить форму' }])
  })

  it('accepts an empty task list', () => {
    expect(parseProtocol('{"summary":"Обсудили итоги.","tasks":[]}', TEXT)).toEqual({ summary: 'Обсудили итоги.', tasks: [] })
  })

  it('drops fields the contract does not know', () => {
    const raw = JSON.stringify({ summary: 'Итог.', tasks: [{ title: 'Дело', priority: 'high' }], mood: 'ok' })
    expect(parseProtocol(raw, TEXT)).toEqual({ summary: 'Итог.', tasks: [{ title: 'Дело' }] })
  })

  it('keeps a quote as a place in the meeting text when the words are really there', () => {
    const raw = JSON.stringify({ summary: 'Итог.', tasks: [{ title: 'Прислать тексты', quote: 'Тексты пришлю до среды' }] })
    expect(parseProtocol(raw, TEXT)?.tasks).toEqual([{ title: 'Прислать тексты', quote: { start: 8, end: 30 } }])
    expect(TEXT.slice(8, 30)).toBe('Тексты пришлю до среды')
  })

  it('drops a quote the model made up, and keeps the task', () => {
    const raw = JSON.stringify({ summary: 'Итог.', tasks: [{ title: 'Прислать тексты', quote: 'Сергей обещал прислать тексты' }] })
    expect(parseProtocol(raw, TEXT)?.tasks).toEqual([{ title: 'Прислать тексты' }])
  })

  it('keeps the calendar day of a deadline', () => {
    const raw = JSON.stringify({ summary: 'Итог.', tasks: [{ title: 'Прислать тексты', deadline: 'до среды', due: '2026-12-23' }] })
    expect(parseProtocol(raw, TEXT)?.tasks).toEqual([{ title: 'Прислать тексты', deadline: 'до среды', due: '2026-12-23' }])
  })

  it.each([['a day that does not exist', '2026-02-30'], ['free text', 'в среду'], ['a date with time', '2026-12-23T10:00:00Z'], ['a number', 20261223]])(
    'drops %s given as the day, and keeps the deadline as said',
    (_name, due) => {
      const raw = JSON.stringify({ summary: 'Итог.', tasks: [{ title: 'Прислать тексты', deadline: 'до среды', due }] })
      expect(parseProtocol(raw, TEXT)?.tasks).toEqual([{ title: 'Прислать тексты', deadline: 'до среды' }])
    },
  )

  it('drops a day that comes without a deadline in the words of the meeting', () => {
    const raw = JSON.stringify({ summary: 'Итог.', tasks: [{ title: 'Прислать тексты', deadline: null, due: '2026-12-23' }] })
    expect(parseProtocol(raw, TEXT)?.tasks).toEqual([{ title: 'Прислать тексты' }])
  })

  it.each([
    ['not JSON', 'Вот ваш протокол:'],
    ['blank content', '   '],
    ['a JSON array', '[]'],
    ['no summary', '{"tasks":[]}'],
    ['an empty summary', '{"summary":" ","tasks":[]}'],
    ['no tasks field', '{"summary":"Итог."}'],
    ['tasks that are not a list', '{"summary":"Итог.","tasks":"нет"}'],
    ['a task without a title', '{"summary":"Итог.","tasks":[{"owner":"Аня"}]}'],
    ['a task that is not an object', '{"summary":"Итог.","tasks":["Подготовить макет"]}'],
  ])('rejects %s', (_name, raw) => {
    expect(parseProtocol(raw, TEXT)).toBeNull()
  })
})
