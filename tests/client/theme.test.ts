import { describe, expect, it } from 'vitest'
import { loadThemeMode, nextThemeMode, saveThemeMode, THEME_KEY } from '../../src/lib/theme'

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

  it('goes round: device, the opposite theme, the same theme, device again', () => {
    expect(nextThemeMode('auto', 'light')).toBe('dark')
    expect(nextThemeMode('dark', 'light')).toBe('light')
    expect(nextThemeMode('light', 'light')).toBe('auto')
    expect(nextThemeMode('auto', 'dark')).toBe('light')
    expect(nextThemeMode('light', 'dark')).toBe('dark')
    expect(nextThemeMode('dark', 'dark')).toBe('auto')
  })
})
