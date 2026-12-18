import { describe, expect, it } from 'vitest'
import { checkText, MAX_TEXT_LENGTH } from '../../shared/contract'

describe('checkText', () => {
  it('rejects an empty text', () => {
    expect(checkText('')).toBe('empty_text')
  })

  it('rejects a text of spaces, tabs and line breaks only', () => {
    expect(checkText('  \t\n \u00a0 ')).toBe('empty_text')
  })

  it('accepts a text at the length limit', () => {
    expect(checkText('а'.repeat(MAX_TEXT_LENGTH))).toBeNull()
  })

  it('rejects a text one character over the limit', () => {
    expect(checkText('а'.repeat(MAX_TEXT_LENGTH + 1))).toBe('text_too_long')
  })
})
