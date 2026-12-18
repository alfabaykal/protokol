import { useEffect, useState, useSyncExternalStore } from 'react'
import { loadTheme, saveTheme, toggled, type Theme } from '@/lib/theme'

const DARK = '(prefers-color-scheme: dark)'

function subscribe(onChange: () => void) {
  const query = window.matchMedia(DARK)
  query.addEventListener('change', onChange)
  return () => query.removeEventListener('change', onChange)
}

const systemTheme = (): Theme => (window.matchMedia(DARK).matches ? 'dark' : 'light')

/** Переключатель темы. Пока человек ничего не выбрал, страница следует за системой. */
export function ThemeToggle() {
  const system = useSyncExternalStore(subscribe, systemTheme)
  const [choice, setChoice] = useState(loadTheme)
  const theme = choice ?? system

  useEffect(() => {
    const root = document.documentElement
    if (choice) root.dataset.theme = choice
    else delete root.dataset.theme
    // Полоса браузера на телефоне красится в цвет страницы той темы, которая сейчас включена.
    const page = getComputedStyle(root).backgroundColor
    for (const meta of document.querySelectorAll('meta[name="theme-color"]')) meta.setAttribute('content', page)
  }, [choice, system])

  const toggle = () => {
    const next = toggled(theme, system)
    saveTheme(next)
    setChoice(next)
  }

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={theme === 'dark' ? 'Включить светлую тему' : 'Включить тёмную тему'}
      className="-mr-2 inline-flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-full text-muted hover:bg-field hover:text-ink"
    >
      <svg aria-hidden viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
        {theme === 'dark' ? (
          <>
            <circle cx="12" cy="12" r="4" />
            <path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4" />
          </>
        ) : (
          <path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5Z" />
        )}
      </svg>
    </button>
  )
}
