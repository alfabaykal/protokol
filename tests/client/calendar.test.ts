import { describe, expect, it } from 'vitest'
import { addDays, isDay, localDay, weekdayIndex, weekStart } from '../../shared/days'
import { agenda, calendarWeeks, toCalendarFile, type DatedTask } from '../../src/lib/calendar'

describe('days', () => {
  it('tells a real calendar day from everything else', () => {
    expect(isDay('2026-12-23')).toBe(true)
    expect(isDay('2028-02-29')).toBe(true)
    for (const value of ['2026-02-30', '2026-13-01', '26-12-23', '2026-12-23T00:00:00Z', ' 2026-12-23', '', null, 20261223]) {
      expect(isDay(value)).toBe(false)
    }
  })

  it('steps over the ends of months and years', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
    expect(addDays('2028-03-01', -1)).toBe('2028-02-29')
  })

  it('counts the week from Monday', () => {
    expect(weekdayIndex('2026-12-18')).toBe(4)
    expect(weekdayIndex('2026-12-20')).toBe(6)
    expect(weekStart('2026-12-20')).toBe('2026-12-14')
    expect(weekStart('2026-12-14')).toBe('2026-12-14')
  })

  it('takes the day from the clock of the person, not from UTC', () => {
    // Конструктор с отдельными числами задаёт местное время, в каком бы поясе ни шёл тест.
    expect(localDay(new Date(2026, 11, 18, 0, 5))).toBe('2026-12-18')
    expect(localDay(new Date(2026, 11, 18, 23, 55))).toBe('2026-12-18')
  })
})

describe('calendarWeeks', () => {
  it('runs from this week to the week of the last deadline', () => {
    const weeks = calendarWeeks(['2026-12-23', '2026-12-29'], '2026-12-18')
    expect(weeks.map((week) => week.days[0])).toEqual(['2026-12-14', '2026-12-21', '2026-12-28'])
    expect(weeks[0].days).toEqual(['2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17', '2026-12-18', '2026-12-19', '2026-12-20'])
    expect(weeks.some((week) => week.gapBefore)).toBe(false)
  })

  it('starts earlier when a deadline has already passed', () => {
    expect(calendarWeeks(['2026-12-09'], '2026-12-18').map((week) => week.days[0])).toEqual(['2026-12-07', '2026-12-14'])
  })

  it('shows one week when everything is due this week', () => {
    expect(calendarWeeks(['2026-12-18'], '2026-12-18')).toHaveLength(1)
  })

  it('folds empty weeks away when the deadlines are far apart', () => {
    const weeks = calendarWeeks(['2026-12-23', '2027-03-10'], '2026-12-18')
    expect(weeks.map((week) => [week.days[0], week.gapBefore])).toEqual([
      ['2026-12-14', false],
      ['2026-12-21', false],
      ['2027-03-08', true],
    ])
  })
})

const tasks: DatedTask[] = [
  { title: 'Выкатить стенд', owner: 'Борис', deadline: 'в понедельник', due: '2026-12-28' },
  { title: 'Прислать тексты', owner: 'Сергей', deadline: 'до среды', due: '2026-12-23' },
  { title: 'Обновить инструкцию', deadline: 'к среде', due: '2026-12-23' },
]

describe('agenda', () => {
  it('sorts days from the nearest and keeps the order of the meeting inside a day', () => {
    expect(agenda(tasks)).toEqual([
      { day: '2026-12-23', tasks: [tasks[1], tasks[2]] },
      { day: '2026-12-28', tasks: [tasks[0]] },
    ])
  })
})

describe('toCalendarFile', () => {
  const options = () => {
    let count = 0
    return { now: new Date('2026-12-18T09:30:15.123Z'), uid: () => `id-${++count}@protokol` }
  }

  it('writes one all-day event per task', () => {
    expect(toCalendarFile(tasks.slice(1), options())).toBe(
      [
        'BEGIN:VCALENDAR',
        'VERSION:2.0',
        'PRODID:-//Protokol//Meeting tasks//RU',
        'CALSCALE:GREGORIAN',
        'METHOD:PUBLISH',
        'BEGIN:VEVENT',
        'UID:id-1@protokol',
        'DTSTAMP:20261218T093015Z',
        'DTSTART;VALUE=DATE:20261223',
        'DTEND;VALUE=DATE:20261224',
        'SUMMARY:Сергей: Прислать тексты',
        'DESCRIPTION:Срок со встречи: до среды',
        'TRANSP:TRANSPARENT',
        'END:VEVENT',
        'BEGIN:VEVENT',
        'UID:id-2@protokol',
        'DTSTAMP:20261218T093015Z',
        'DTSTART;VALUE=DATE:20261223',
        'DTEND;VALUE=DATE:20261224',
        'SUMMARY:Обновить инструкцию',
        'DESCRIPTION:Срок со встречи: к среде',
        'TRANSP:TRANSPARENT',
        'END:VEVENT',
        'END:VCALENDAR',
        '',
      ].join('\r\n'),
    )
  })

  it('ends an event on the last day of a year in the next year', () => {
    const file = toCalendarFile([{ title: 'Закрыть год', due: '2026-12-31' }], options())
    expect(file).toContain('DTSTART;VALUE=DATE:20261231\r\nDTEND;VALUE=DATE:20270101\r\n')
  })

  it('escapes the characters that have a meaning in the format', () => {
    const file = toCalendarFile([{ title: 'Сверить A\\B; C, D\nи E', due: '2026-12-23' }], options())
    expect(file).toContain('SUMMARY:Сверить A\\\\B\\; C\\, D\\nи E\r\n')
  })

  it('folds long lines at 75 bytes without cutting a letter in half', () => {
    const title = 'Подготовить подробный отчёт о результатах нагрузочного тестирования новой формы заявки'
    const file = toCalendarFile([{ title, owner: 'Аня', due: '2026-12-23' }], options())
    const bytes = new TextEncoder()
    for (const line of file.split('\r\n')) expect(bytes.encode(line).length).toBeLessThanOrEqual(75)
    // Читатель файла склеивает продолжения обратно: заголовок должен вернуться целым.
    expect(file.replace(/\r\n /g, '')).toContain(`SUMMARY:Аня: ${title}\r\n`)
  })
})
