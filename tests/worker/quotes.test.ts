import { describe, expect, it } from 'vitest'
import { locateQuote } from '../../worker/quotes'

const TEXT = 'Аня: Макет экрана «Спасибо за заявку» ещё не готов.\nЯ подготовлю  его до среды.'
const found = (quote: string) => {
  const span = locateQuote(TEXT, quote)
  return span && TEXT.slice(span.start, span.end)
}

describe('locateQuote', () => {
  it('finds the exact words and returns their place in the text', () => {
    expect(found('Я подготовлю  его до среды')).toBe('Я подготовлю  его до среды')
  })

  it('does not mind case, extra spaces, line breaks, «ё» and the kind of quote marks', () => {
    expect(found('я подготовлю его до среды')).toBe('Я подготовлю  его до среды')
    expect(found('Макет экрана "Спасибо за заявку" еще не готов')).toBe('Макет экрана «Спасибо за заявку» ещё не готов')
    expect(found('ещё не готов. Я подготовлю его')).toBe('ещё не готов.\nЯ подготовлю  его')
  })

  it('ignores quote marks and dots the model wrapped the phrase in', () => {
    expect(found('«Я подготовлю его до среды.»')).toBe('Я подготовлю  его до среды')
    expect(found('…подготовлю его до среды…')).toBe('подготовлю  его до среды')
  })

  it('finds a phrase the model cut short and closed with its own full stop', () => {
    const text = 'Борис: Я его выкачу на стенд в пятницу утром, после того как починю загрузку.'
    const span = locateQuote(text, 'Я его выкачу на стенд в пятницу утром.')
    expect(span && text.slice(span.start, span.end)).toBe('Я его выкачу на стенд в пятницу утром')
  })

  it('does not mind punctuation between the words', () => {
    const text = 'Лена: Посчитаю по устройствам, сколько бросают. К пятнице сделаю, раньше не успею.'
    const span = locateQuote(text, 'Посчитаю по устройствам — сколько бросают, к пятнице сделаю.')
    expect(span && text.slice(span.start, span.end)).toBe('Посчитаю по устройствам, сколько бросают. К пятнице сделаю')
  })

  it('takes the longest part when the model skipped words in the middle', () => {
    expect(found('Макет экрана … Я подготовлю его до среды')).toBe('Я подготовлю  его до среды')
    expect(found('Макет экрана [...] подготовлю его до среды')).toBe('подготовлю  его до среды')
  })

  it('finds nothing when the words differ, whatever the punctuation', () => {
    expect(locateQuote(TEXT, 'Я подготовлю, его до пятницы.')).toBeUndefined()
    expect(locateQuote(TEXT, '... — ... , , , ... !!!')).toBeUndefined()
  })

  it('finds nothing for a paraphrase', () => {
    expect(locateQuote(TEXT, 'Аня подготовит макет до среды')).toBeUndefined()
  })

  it('finds nothing for a phrase too short to prove anything', () => {
    expect(locateQuote(TEXT, 'Аня')).toBeUndefined()
    expect(locateQuote(TEXT, '   ')).toBeUndefined()
  })
})
