import { describe, expect, it } from 'vitest'
import { afterOwner, ownerMarkdown, taskLine, toMarkdown } from '../../src/lib/format'

describe('afterOwner', () => {
  it('lowers the first letter of the action', () => {
    expect(afterOwner('Подготовить макет')).toBe('подготовить макет')
  })

  it('keeps an acronym at the start as it is', () => {
    expect(afterOwner('API обновить до второй версии')).toBe('API обновить до второй версии')
  })

  it('handles a one-letter and an empty title', () => {
    expect(afterOwner('Я')).toBe('я')
    expect(afterOwner('')).toBe('')
  })
})

describe('taskLine', () => {
  it('puts the owner first, as in the assignment example', () => {
    expect(taskLine({ title: 'Подготовить макет', owner: 'Аня' })).toBe('Аня — подготовить макет')
  })

  it('adds the deadline only when there is one', () => {
    expect(taskLine({ title: 'Прислать тексты', owner: 'Сергей', deadline: 'до среды' })).toBe('Сергей — прислать тексты (срок: до среды)')
  })

  it('shows a task without an owner as the action alone', () => {
    expect(taskLine({ title: 'Разобраться с логами' })).toBe('Разобраться с логами')
    expect(taskLine({ title: 'Купить торт', deadline: 'к четвергу' })).toBe('Купить торт (срок: к четвергу)')
  })
})

describe('toMarkdown', () => {
  it('writes both sections with the tasks as a list', () => {
    const markdown = toMarkdown({
      summary: 'Команда договорилась выпустить первую версию в пятницу.',
      tasks: [{ title: 'Подготовить макет', owner: 'Аня' }, { title: 'Проверить форму', owner: 'Борис' }],
    })
    expect(markdown).toBe(
      '## Резюме встречи\n\nКоманда договорилась выпустить первую версию в пятницу.\n\n## Задачи\n\n- Аня — подготовить макет\n- Борис — проверить форму\n',
    )
  })

  it('says plainly that no tasks were discussed', () => {
    expect(toMarkdown({ summary: 'Обсудили итоги квартала.', tasks: [] })).toBe(
      '## Резюме встречи\n\nОбсудили итоги квартала.\n\n## Задачи\n\nЗадачи на встрече не обсуждали.\n',
    )
  })
})

describe('ownerMarkdown', () => {
  const tasks = [
    { title: 'Подготовить макет', owner: 'Аня', deadline: 'до среды' },
    { title: 'Проверить форму', owner: 'Борис' },
    { title: 'Обновить инструкцию' },
    { title: 'Показать макет команде', owner: 'Аня' },
  ]

  it('collects every task of one person, in the order of the meeting', () => {
    expect(ownerMarkdown('Аня', tasks)).toBe('**Аня**\n\n- Подготовить макет (срок: до среды)\n- Показать макет команде\n')
  })

  it('leaves other people and unassigned tasks out', () => {
    expect(ownerMarkdown('Борис', tasks)).toBe('**Борис**\n\n- Проверить форму\n')
  })
})
