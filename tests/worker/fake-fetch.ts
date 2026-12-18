export interface Call {
  url: string
  headers: Record<string, string>
  body: any
}

/**
 * Подмена fetch: отдаёт заранее заданные ответы по очереди и записывает, что у неё просили.
 * Как и настоящий fetch в Workers, отказывается работать, если её вызвали методом чужого объекта.
 */
export function fakeFetch(...responses: (Response | Error)[]) {
  const calls: Call[] = []
  const queue = [...responses]
  const fetch = async function (this: unknown, input: RequestInfo | URL, init?: RequestInit) {
    if (this !== undefined) throw new TypeError('Illegal invocation')
    calls.push({
      url: String(input),
      headers: Object.fromEntries(new Headers(init?.headers).entries()),
      body: JSON.parse(String(init?.body)),
    })
    const next = queue.shift()
    if (!next) throw new Error('fakeFetch: no response left')
    if (next instanceof Error) throw next
    return next
  } as typeof globalThis.fetch
  return { fetch, calls }
}

export const never = new AbortController().signal
