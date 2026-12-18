import type { Span } from '../shared/contract'

/** Короче этого цитата ничего не доказывает: «Аня» найдётся где угодно. */
const MIN_QUOTE_LENGTH = 10

/** Приводит символ к виду для сравнения: без регистра, «ё» как «е», любые кавычки и тире одинаковы. */
function fold(char: string): string {
  const lower = char.toLowerCase()
  if (lower === 'ё') return 'е'
  if ('«»“”„"\''.includes(lower)) return '"'
  if ('—–−'.includes(lower)) return '-'
  return lower
}

/** Текст для сравнения и для каждого его символа — позиция в исходной строке. Пробельные серии схлопнуты. */
function normalize(text: string): { folded: string; positions: number[] } {
  let folded = ''
  const positions: number[] = []
  let pendingSpace = false
  for (let index = 0; index < text.length; index++) {
    const char = text[index]
    if (/\s/.test(char)) {
      pendingSpace = folded.length > 0
      continue
    }
    if (pendingSpace) {
      folded += ' '
      positions.push(index - 1)
      pendingSpace = false
    }
    const piece = fold(char)
    for (let part = 0; part < piece.length; part++) {
      folded += piece[part]
      positions.push(index)
    }
  }
  return { folded, positions }
}

/**
 * Ищет в тексте встречи фразу, на которую сослалась модель. Модели не верим на слово:
 * отрезок возвращается, только если фраза действительно есть в тексте. Различия в регистре,
 * пробелах, кавычках и «ё» не мешают; пересказ своими словами не находится.
 */
export function locateQuote(text: string, quote: string): Span | undefined {
  const needle = normalize(quote.replace(/^[\s"«»“”„….]+|[\s"«»“”„…]+$/g, '')).folded
  if (needle.length < MIN_QUOTE_LENGTH) return undefined
  const { folded, positions } = normalize(text)
  const at = folded.indexOf(needle)
  if (at === -1) return undefined
  return { start: positions[at], end: positions[at + needle.length - 1] + 1 }
}
