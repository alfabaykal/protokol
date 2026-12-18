import { describe, expect, it } from 'vitest'
import { groupMarkdown, groupTasks, toMarkdown } from '../../src/lib/format'

const tasks = [
  { title: 'Починить загрузку', owner: 'Борис', deadline: 'к четвергу' },
  { title: 'Дорисовать пустые экраны', owner: 'Аня' },
  { title: 'Проверить текст согласия' },
  { title: 'Выкатить стенд', owner: 'Борис' },
  { title: 'Купить торт', deadline: 'к пятнице' },
]

describe('groupTasks', () => {
  it('gathers each person’s tasks, people in the order they first got one', () => {
    expect(groupTasks(tasks).map((group) => [group.owner, group.tasks.map((task) => task.title)])).toEqual([
      ['Борис', ['Починить загрузку', 'Выкатить стенд']],
      ['Аня', ['Дорисовать пустые экраны']],
      [null, ['Проверить текст согласия', 'Купить торт']],
    ])
  })

  it('has no unassigned group when every task has an owner', () => {
    expect(groupTasks([tasks[0], tasks[1]]).map((group) => group.owner)).toEqual(['Борис', 'Аня'])
  })

  it('gives nothing for no tasks', () => {
    expect(groupTasks([])).toEqual([])
  })
})

describe('groupMarkdown', () => {
  it('lists one person’s tasks under the name, with deadlines where there are any', () => {
    expect(groupMarkdown(groupTasks(tasks)[0])).toBe('**Борис**\n\n- Починить загрузку (срок: к четвергу)\n- Выкатить стенд\n')
  })

  it('names the group of tasks nobody took', () => {
    expect(groupMarkdown(groupTasks(tasks)[2])).toBe('**Без ответственного**\n\n- Проверить текст согласия\n- Купить торт (срок: к пятнице)\n')
  })
})

describe('toMarkdown', () => {
  it('writes the summary and the tasks grouped by person', () => {
    expect(toMarkdown({ summary: 'Договорились о запуске.', tasks: [tasks[0], tasks[1], tasks[3]] })).toBe(
      '## Резюме встречи\n\nДоговорились о запуске.\n\n## Задачи\n\n**Борис**\n\n- Починить загрузку (срок: к четвергу)\n- Выкатить стенд\n\n**Аня**\n\n- Дорисовать пустые экраны\n',
    )
  })

  it('says plainly that no tasks were discussed', () => {
    expect(toMarkdown({ summary: 'Обсудили итоги.', tasks: [] })).toBe('## Резюме встречи\n\nОбсудили итоги.\n\n## Задачи\n\nЗадачи на встрече не обсуждали.\n')
  })
})
