import { useSyncExternalStore } from 'react'

/** Подходит ли экран под медиа-запрос; значение обновляется, когда окно меняют. */
export function useMedia(query: string): boolean {
  return useSyncExternalStore(
    (onChange) => {
      const list = window.matchMedia(query)
      list.addEventListener('change', onChange)
      return () => list.removeEventListener('change', onChange)
    },
    () => window.matchMedia(query).matches,
  )
}
