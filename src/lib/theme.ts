export type Theme = 'light' | 'dark'

/** Тот же ключ читает скрипт в index.html до первой отрисовки. */
export const THEME_KEY = 'protokol:theme'

type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

function safeStorage(): Store | undefined {
  try {
    return globalThis.localStorage
  } catch {
    return undefined
  }
}

/** Тема, которую человек выбрал сам. null — выбора нет, тема идёт за системой. */
export function loadTheme(storage: Store | undefined = safeStorage()): Theme | null {
  try {
    const value = storage?.getItem(THEME_KEY)
    return value === 'light' || value === 'dark' ? value : null
  } catch {
    return null
  }
}

export function saveTheme(theme: Theme | null, storage: Store | undefined = safeStorage()): void {
  try {
    if (theme) storage?.setItem(THEME_KEY, theme)
    else storage?.removeItem(THEME_KEY)
  } catch {
    // Хранилище недоступно: выбор проживёт до перезагрузки страницы.
  }
}

/**
 * Что запомнить после нажатия на переключатель. Если человек вернулся к теме системы,
 * выбор сбрасывается: дальше страница снова следует за системой, в том числе при смене дня и ночи.
 */
export function toggled(current: Theme, system: Theme): Theme | null {
  const next: Theme = current === 'dark' ? 'light' : 'dark'
  return next === system ? null : next
}
