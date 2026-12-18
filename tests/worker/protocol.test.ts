import { describe, expect, it } from 'vitest'
import { parseProtocol } from '../../worker/protocol'

describe('parseProtocol', () => {
  it('reads a summary and tasks with owner and deadline', () => {
    const raw = JSON.stringify({
      summary: ' Договорились о релизе. ',
      tasks: [{ title: 'Прислать тексты', owner: 'Сергей', deadline: 'до среды' }],
    })
    expect(parseProtocol(raw)).toEqual({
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
    expect(parseProtocol(raw)?.tasks).toEqual([{ title: 'Подготовить макет' }, { title: 'Проверить форму' }])
  })

  it('accepts an empty task list', () => {
    expect(parseProtocol('{"summary":"Обсудили итоги.","tasks":[]}')).toEqual({ summary: 'Обсудили итоги.', tasks: [] })
  })

  it('drops fields the contract does not know', () => {
    const raw = JSON.stringify({ summary: 'Итог.', tasks: [{ title: 'Дело', priority: 'high' }], mood: 'ok' })
    expect(parseProtocol(raw)).toEqual({ summary: 'Итог.', tasks: [{ title: 'Дело' }] })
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
    expect(parseProtocol(raw)).toBeNull()
  })
})
