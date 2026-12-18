import { useEffect, useState, useSyncExternalStore, type ReactNode } from 'react'
import { loadThemeMode, nextThemeMode, saveThemeMode, type ThemeMode } from '@/lib/theme'

const DARK = '(prefers-color-scheme: dark)'
const REDUCED_MOTION = '(prefers-reduced-motion: reduce)'

function subscribe(onChange: () => void) {
  const query = window.matchMedia(DARK)
  query.addEventListener('change', onChange)
  return () => query.removeEventListener('change', onChange)
}

const deviceIsDark = () => window.matchMedia(DARK).matches

/** Полоса браузера на телефоне красится в цвет страницы той темы, которая сейчас включена. */
function syncBrowserBar() {
  const page = getComputedStyle(document.documentElement).backgroundColor
  for (const meta of document.querySelectorAll('meta[name="theme-color"]')) meta.setAttribute('content', page)
}

/** Ставит режим на страницу: дальше цвета выбирает CSS по color-scheme. */
function applyMode(mode: ThemeMode) {
  const root = document.documentElement
  if (mode === 'auto') delete root.dataset.theme
  else root.dataset.theme = mode
  syncBrowserBar()
}

const icon = (children: ReactNode) => (
  <svg aria-hidden viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
    {children}
  </svg>
)

const MODES: { mode: ThemeMode; label: string; icon: ReactNode }[] = [
  {
    mode: 'auto',
    label: 'как на устройстве',
    // Круг, наполовину светлый и наполовину тёмный.
    icon: icon(
      <>
        <circle cx="12" cy="12" r="8.5" />
        <path d="M12 3.5a8.5 8.5 0 0 1 0 17Z" fill="currentColor" />
      </>,
    ),
  },
  {
    mode: 'light',
    label: 'светлая',
    icon: icon(
      <>
        <circle cx="12" cy="12" r="4" />
        <path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4" />
      </>,
    ),
  },
  { mode: 'dark', label: 'тёмная', icon: icon(<path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5Z" />) },
]

/** Тема одной кнопкой: нажатие переключает режим по кругу, значок показывает текущий. */
export function ThemeSwitch() {
  const [mode, setMode] = useState(loadThemeMode)
  // В режиме «как на устройстве» система может сменить тему сама, например вечером.
  const deviceDark = useSyncExternalStore(subscribe, deviceIsDark)

  // Сохранённый режим на страницу ставит скрипт в index.html ещё до первой отрисовки; здесь за темой идёт только полоса браузера.
  useEffect(syncBrowserBar, [deviceDark])

  const choose = (next: ThemeMode) => {
    saveThemeMode(next)
    setMode(next)
    // Браузер снимает страницу до и после и плавно перетекает из одного снимка в другой.
    if (document.startViewTransition && !window.matchMedia(REDUCED_MOTION).matches) document.startViewTransition(() => applyMode(next))
    else applyMode(next)
  }

  const current = MODES.find((item) => item.mode === mode)!
  const next = nextThemeMode(mode, deviceDark ? 'dark' : 'light')

  return (
    <button
      type="button"
      onClick={() => choose(next)}
      aria-label={`Тема: ${current.label}. Переключить`}
      title={`Тема: ${current.label}`}
      className="inline-flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-full border border-line text-muted hover:border-muted hover:text-ink"
    >
      {current.icon}
    </button>
  )
}
