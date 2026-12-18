import { describe, expect, it } from 'vitest'
import { summarySoFar } from '../../worker/summary-stream'

describe('summarySoFar', () => {
  it('is empty until the summary string has started', () => {
    expect(summarySoFar('')).toBe('')
    expect(summarySoFar('{\n  "summ')).toBe('')
    expect(summarySoFar('{"summary":')).toBe('')
  })

  it('gives the part of the summary that has arrived', () => {
    expect(summarySoFar('{"summary": "Команда дого')).toBe('Команда дого')
    expect(summarySoFar('{\n  "summary" : "Итог')).toBe('Итог')
  })

  it('stops at the end of the summary and ignores the rest of the answer', () => {
    expect(summarySoFar('{"summary": "Итог.", "tasks": [{"title": "Дело"}]}')).toBe('Итог.')
  })

  it('decodes escapes, including quotes inside the summary', () => {
    expect(summarySoFar('{"summary": "Экран \\"Спасибо\\"\\nи \\u0444орма')).toBe('Экран "Спасибо"\nи форма')
  })

  it('waits for an escape that is cut in the middle', () => {
    expect(summarySoFar('{"summary": "Итог\\')).toBe('Итог')
    expect(summarySoFar('{"summary": "Итог\\u04')).toBe('Итог')
  })

  it('is empty when the answer does not start with the summary', () => {
    expect(summarySoFar('{"tasks": [], "summary": "Итог"}')).toBe('')
  })
})
