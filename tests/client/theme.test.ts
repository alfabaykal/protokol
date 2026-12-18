import { describe, expect, it } from 'vitest'
import { loadTheme, saveTheme, THEME_KEY, toggled } from '../../src/lib/theme'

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
    saveTheme('dark', storage)
    expect(loadTheme(storage)).toBe('dark')
  })

  it('forgets the choice when it is cleared', () => {
    const storage = memory({ [THEME_KEY]: 'dark' })
    saveTheme(null, storage)
    expect(storage.data.has(THEME_KEY)).toBe(false)
    expect(loadTheme(storage)).toBeNull()
  })

  it('ignores a stored value that is not a theme', () => {
    expect(loadTheme(memory({ [THEME_KEY]: 'sepia' }))).toBeNull()
  })

  it('works without storage', () => {
    expect(loadTheme(broken)).toBeNull()
    expect(() => saveTheme('dark', broken)).not.toThrow()
    expect(loadTheme(undefined)).toBeNull()
  })

  it('stores a theme that differs from the system and goes back to following the system otherwise', () => {
    expect(toggled('light', 'light')).toBe('dark')
    expect(toggled('dark', 'light')).toBeNull()
    expect(toggled('dark', 'dark')).toBe('light')
    expect(toggled('light', 'dark')).toBeNull()
  })
})
