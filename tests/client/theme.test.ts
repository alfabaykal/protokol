import { describe, expect, it } from 'vitest'
import { loadThemeMode, saveThemeMode, THEME_KEY } from '../../src/lib/theme'

function memory(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial))
  return {
    data,
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
    removeItem: (key: string) => void data.delete(key),
  }
}

const broken = {
  getItem: () => {
    throw new Error('denied')
  },
  setItem: () => {
    throw new Error('denied')
  },
  removeItem: () => {
    throw new Error('denied')
  },
}

describe('theme choice', () => {
  it('remembers the chosen theme', () => {
    const storage = memory()
    saveThemeMode('dark', storage)
    expect(loadThemeMode(storage)).toBe('dark')
  })

  it('keeps nothing for the device mode', () => {
    const storage = memory({ [THEME_KEY]: 'dark' })
    saveThemeMode('auto', storage)
    expect(storage.data.has(THEME_KEY)).toBe(false)
    expect(loadThemeMode(storage)).toBe('auto')
  })

  it('ignores a stored value that is not a theme', () => {
    expect(loadThemeMode(memory({ [THEME_KEY]: 'sepia' }))).toBe('auto')
  })

  it('works without storage', () => {
    expect(loadThemeMode(broken)).toBe('auto')
    expect(() => saveThemeMode('dark', broken)).not.toThrow()
    expect(loadThemeMode(undefined)).toBe('auto')
  })
})
