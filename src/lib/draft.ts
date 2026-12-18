const KEY = 'protokol:draft'

/** Черновик живёт до закрытия вкладки. Если хранилище недоступно (приватный режим, запрет), работаем без него. */
export function loadDraft(storage: Pick<Storage, 'getItem'> | undefined = safeStorage()): string {
  try {
    return storage?.getItem(KEY) ?? ''
  } catch {
    return ''
  }
}

export function saveDraft(text: string, storage: Pick<Storage, 'setItem'> | undefined = safeStorage()): void {
  try {
    storage?.setItem(KEY, text)
  } catch {
    // Переполнение или запрет: черновик просто не сохранится.
  }
}

function safeStorage(): Storage | undefined {
  try {
    return globalThis.sessionStorage
  } catch {
    return undefined
  }
}
