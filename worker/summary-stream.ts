const SUMMARY_START = /^\s*\{\s*"summary"\s*:\s*"/

/**
 * Достаёт из недописанного JSON-ответа модели ту часть резюме, которая уже пришла.
 * Ответ начинается с {"summary": "…: читаем строку до закрывающей кавычки или до конца того, что есть.
 * Незаконченную экранированную последовательность в хвосте не трогаем: она дойдёт со следующим куском.
 */
export function summarySoFar(partialJson: string): string {
  const start = SUMMARY_START.exec(partialJson)
  if (!start) return ''
  let result = ''
  for (let index = start[0].length; index < partialJson.length; index++) {
    const char = partialJson[index]
    if (char === '"') break
    if (char !== '\\') {
      result += char
      continue
    }
    const next = partialJson[index + 1]
    if (next === undefined) break
    if (next === 'u') {
      const hex = partialJson.slice(index + 2, index + 6)
      if (hex.length < 4) break
      result += String.fromCharCode(Number.parseInt(hex, 16))
      index += 5
      continue
    }
    result += ({ n: '\n', t: '\t', r: '\r', b: '\b', f: '\f' } as Record<string, string>)[next] ?? next
    index += 1
  }
  return result
}
