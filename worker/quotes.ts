import type { Span } from '../shared/contract'

/** Короче этого цитата ничего не доказывает: «Аня» найдётся где угодно. */
const MIN_QUOTE_LENGTH = 10

/** Буква или цифра. Всё остальное для сравнения — промежуток между словами. */
const WORD_CHAR = /[\p{L}\p{N}]/u

/** Так модель помечает пропущенные слова: «…», «...», «[...]». */
const OMISSION = /\[?(?:…|\.{3,})\]?/

/**
 * Слова текста для сравнения и для каждого символа — позиция в исходной строке.
 * Регистр и «ё» не различаются, пробелы и знаки препинания между словами схлопнуты в один пробел.
 */
function normalize(text: string): { folded: string; positions: number[] } {
  let folded = ''
  const positions: number[] = []
  let gapAt = -1
  for (let index = 0; index < text.length; index++) {
    const char = text[index]
    if (!WORD_CHAR.test(char)) {
      if (folded.length > 0 && gapAt === -1) gapAt = index
      continue
    }
    if (gapAt !== -1) {
      folded += ' '
      positions.push(gapAt)
      gapAt = -1
    }
    const piece = char.toLowerCase().replace('ё', 'е')
    for (let part = 0; part < piece.length; part++) {
      folded += piece[part]
      positions.push(index)
    }
  }
  return { folded, positions }
}

/**
 * Ищет в тексте встречи фразу, на которую сослалась модель. Модели не верим на слово:
 * отрезок возвращается, только если эти слова подряд действительно есть в тексте.
 * Регистр, «ё», пробелы и знаки препинания не мешают: модель часто обрывает фразу раньше
 * говорящего и ставит точку на месте запятой. Пересказ своими словами не находится.
 * Если модель пропустила середину фразы, берётся самая длинная её часть, которая есть в тексте.
 */
export function locateQuote(text: string, quote: string): Span | undefined {
  const { folded, positions } = normalize(text)
  let best: Span | undefined
  let bestLength = 0
  for (const part of [quote, ...quote.split(OMISSION)]) {
    const needle = normalize(part).folded
    if (needle.length < MIN_QUOTE_LENGTH || needle.length <= bestLength) continue
    const at = folded.indexOf(needle)
    if (at === -1) continue
    best = { start: positions[at], end: positions[at + needle.length - 1] + 1 }
    bestLength = needle.length
  }
  return best
}
