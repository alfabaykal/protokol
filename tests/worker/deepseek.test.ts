import { describe, expect, it } from 'vitest'
import { generateProtocol, ModelBadOutputError, ModelUnavailableError } from '../../worker/deepseek'
import { fakeFetch, never } from './fake-fetch'

/** Ответ DeepSeek потоком: текст сообщения режется на куски по три символа, как это делает настоящий API. */
function completion(content: string): Response {
  const pieces = content.match(/[\s\S]{1,3}/g) ?? []
  const events = pieces.map((piece) => `data: ${JSON.stringify({ choices: [{ delta: { content: piece } }] })}\n\n`)
  return new Response(events.join('') + 'data: [DONE]\n\n', { headers: { 'content-type': 'text/event-stream' } })
}
const good = '{"summary":"Итог.","tasks":[{"title":"Подготовить макет","owner":"Аня","deadline":null}]}'
const config = (fetch: typeof globalThis.fetch) => ({ apiKey: 'test-key', model: 'deepseek-v4-pro', fetch })

describe('generateProtocol', () => {
  it('sends the transcript as data in the user message and asks for JSON', async () => {
    const { fetch, calls } = fakeFetch(completion(good))
    await generateProtocol('Аня подготовит макет.', config(fetch), never)

    expect(calls).toHaveLength(1)
    expect(calls[0].url).toBe('https://api.deepseek.com/chat/completions')
    expect(calls[0].headers.authorization).toBe('Bearer test-key')
    expect(calls[0].body.model).toBe('deepseek-v4-pro')
    expect(calls[0].body.response_format).toEqual({ type: 'json_object' })
    expect(calls[0].body.stream).toBe(true)
    expect(calls[0].body.messages[0].role).toBe('system')
    expect(calls[0].body.messages[1]).toEqual({ role: 'user', content: '<transcript>\nАня подготовит макет.\n</transcript>' })
  })

  it('returns the parsed protocol', async () => {
    const { fetch } = fakeFetch(completion(good))
    expect(await generateProtocol('текст', config(fetch), never)).toEqual({
      summary: 'Итог.',
      tasks: [{ title: 'Подготовить макет', owner: 'Аня' }],
    })
  })

  it('hands over the summary piece by piece while the answer is still coming', async () => {
    const { fetch } = fakeFetch(completion('{"summary":"Команда договорилась о релизе.","tasks":[]}'))
    const pieces: string[] = []
    await generateProtocol('текст', config(fetch), never, (delta) => pieces.push(delta))
    expect(pieces.length).toBeGreaterThan(3)
    expect(pieces.join('')).toBe('Команда договорилась о релизе.')
  })

  it('does not print the summary twice when it has to ask again', async () => {
    const { fetch } = fakeFetch(completion('{"summary":"Черновик","tasks":'), completion(good))
    const pieces: string[] = []
    await generateProtocol('текст', config(fetch), never, (delta) => pieces.push(delta))
    expect(pieces.join('')).toBe('Черновик')
  })

  it('asks once more when the first answer is blank, as the DeepSeek docs advise', async () => {
    const { fetch, calls } = fakeFetch(completion('   '), completion(good))
    const protocol = await generateProtocol('текст', config(fetch), never)
    expect(calls).toHaveLength(2)
    expect(protocol.summary).toBe('Итог.')
  })

  it('gives up with ModelBadOutputError after two unusable answers', async () => {
    const { fetch, calls } = fakeFetch(completion('не JSON'), completion('{"summary":""}'))
    await expect(generateProtocol('текст', config(fetch), never)).rejects.toBeInstanceOf(ModelBadOutputError)
    expect(calls).toHaveLength(2)
  })

  it('reports ModelUnavailableError when DeepSeek answers with an error status', async () => {
    const { fetch } = fakeFetch(new Response('no balance', { status: 402 }))
    await expect(generateProtocol('текст', config(fetch), never)).rejects.toBeInstanceOf(ModelUnavailableError)
  })

  it('reports ModelUnavailableError when the request itself fails', async () => {
    const { fetch } = fakeFetch(new TypeError('network down'))
    await expect(generateProtocol('текст', config(fetch), never)).rejects.toBeInstanceOf(ModelUnavailableError)
  })
})
