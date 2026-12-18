import { describe, expect, it } from 'vitest'
import { loadDraft, saveDraft } from '../../src/lib/draft'

function memory() {
  const items = new Map<string, string>()
  return { getItem: (key: string) => items.get(key) ?? null, setItem: (key: string, value: string) => void items.set(key, value) }
}

describe('draft', () => {
  it('gives back the text that was saved', () => {
    const storage = memory()
    saveDraft('Аня подготовит макет.', storage)
    expect(loadDraft(storage)).toBe('Аня подготовит макет.')
  })

  it('starts empty', () => {
    expect(loadDraft(memory())).toBe('')
  })

  it('works without a storage and with one that throws', () => {
    const broken = {
      getItem: () => {
        throw new Error('denied')
      },
      setItem: () => {
        throw new Error('quota')
      },
    }
    expect(loadDraft(broken)).toBe('')
    expect(() => saveDraft('текст', broken)).not.toThrow()
    expect(loadDraft(undefined)).toBe('')
  })
})
