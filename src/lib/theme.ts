export type Theme = 'light' | 'dark'
/** auto — тема идёт за устройством. */
export type ThemeMode = 'auto' | Theme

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

/** Режим, который человек выбрал. Если ничего не выбирал, это auto. */
export function loadThemeMode(storage: Store | undefined = safeStorage()): ThemeMode {
  try {
    const value = storage?.getItem(THEME_KEY)
    return value === 'light' || value === 'dark' ? value : 'auto'
  } catch {
    return 'auto'
  }
}

/** auto не хранится: пустое хранилище и значит «как на устройстве». */
export function saveThemeMode(mode: ThemeMode, storage: Store | undefined = safeStorage()): void {
  try {
    if (mode === 'auto') storage?.removeItem(THEME_KEY)
    else storage?.setItem(THEME_KEY, mode)
  } catch {
    // Хранилище недоступно: выбор проживёт до перезагрузки страницы.
  }
}

/**
 * Следующий режим по нажатию на кнопку. Первый шаг из «как на устройстве» ведёт в тему,
 * противоположную теме устройства, чтобы нажатие всегда было видно; третий возвращает к устройству.
 */
export function nextThemeMode(mode: ThemeMode, device: Theme): ThemeMode {
  const opposite: Theme = device === 'dark' ? 'light' : 'dark'
  const cycle: ThemeMode[] = ['auto', opposite, device]
  return cycle[(cycle.indexOf(mode) + 1) % cycle.length]
}
