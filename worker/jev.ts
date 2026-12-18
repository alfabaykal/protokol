import type { Protocol, Task } from '../shared/contract'

const ENDPOINT = 'https://api.typesafe.ai/v1/systemone'
/** Версия закреплена: пороги ниже подобраны на ней, а между версиями вероятности сдвигаются. */
const MODEL = 'jev-1.16.0'
/**
 * Обычный запрос к Jev вмещает 32 тыс. токенов на вопрос. Русский текст длиннее этого числа символов
 * может не поместиться, поэтому для него включаем длинный контекст заголовком из документации.
 */
const LONG_CONTEXT_FROM_CHARS = 30_000

/** Ниже этой вероятности считаем, что текст не похож на встречу. Порог низкий: лучше пропустить лишнее, чем остановить нормальный текст. */
export const MEETING_THRESHOLD = 0.25
/** Ниже этой вероятности считаем, что ответственный или срок в тексте явно не названы. */
export const EVIDENCE_THRESHOLD = 0.5

export interface JevConfig {
  apiKey: string
  fetch: typeof fetch
}

type Questions = Record<string, { type: 'noul'; instructions: string; criteria?: { true: string; false: string } }>

/** Один запрос к Jev: текст встречи и набор вопросов «да/нет». Возвращает вероятность «да» по каждому вопросу. */
async function ask(state: string, questions: Questions, config: JevConfig, signal: AbortSignal): Promise<Record<string, number>> {
  // fetch в Workers нельзя вызывать методом объекта, поэтому берём функцию отдельно.
  const send = config.fetch
  const response = await send(ENDPOINT, {
    method: 'POST',
    signal,
    headers: {
      'content-type': 'application/json',
      authorization: `Bearer ${config.apiKey}`,
      ...(state.length > LONG_CONTEXT_FROM_CHARS ? { 'typesafe-danger-zone-long-context': 'true' } : {}),
    },
    body: JSON.stringify({ model: MODEL, state, questions }),
  })
  if (!response.ok) {
    // В журнал идёт ответ Jev и форма ключа, но не сам ключ: так видно, почему его не приняли.
    const reply = (await response.text().catch(() => '')).slice(0, 200)
    const key = config.apiKey
    const shape = `${key.length} chars${/\s/.test(key) ? ', has whitespace' : ''}${/^bearer/i.test(key) ? ', starts with Bearer' : ''}`
    throw new Error(`Jev answered ${response.status}: ${reply} (key: ${shape})`)
  }
  const body = (await response.json()) as { answers?: Record<string, { noul?: unknown }> }
  const result: Record<string, number> = {}
  for (const id of Object.keys(questions)) {
    const value = body.answers?.[id]?.noul
    if (typeof value !== 'number') throw new Error(`Jev gave no answer for ${id}`)
    result[id] = value
  }
  return result
}

/** Похож ли текст на встречу. Стоит на входе, чтобы не тратить дорогой вызов модели на посторонний текст. */
export async function looksLikeMeeting(text: string, config: JevConfig, signal: AbortSignal): Promise<boolean> {
  const answers = await ask(
    text,
    {
      meeting: {
        type: 'noul',
        instructions: 'Is this text a transcript, notes or a recap of a meeting or a work discussion?',
        criteria: {
          true: 'People discuss, agree on or report something: a call, a meeting, a chat, a stand-up, even a very short recap of what was agreed',
          false: 'Unrelated content: a recipe, an article, code, a poem, random characters, a single question to an assistant',
        },
      },
    },
    config,
    signal,
  )
  return answers.meeting >= MEETING_THRESHOLD
}

/**
 * Сверяет ответственных и сроки с текстом встречи. Поле, которое текст явно не подтверждает,
 * убирается: задание требует показывать только то, что назвали на встрече.
 */
export async function keepStatedDetails(text: string, protocol: Protocol, config: JevConfig, signal: AbortSignal): Promise<Protocol> {
  const questions: Questions = {}
  protocol.tasks.forEach((task, index) => {
    if (task.owner) {
      questions[`owner_${index}`] = {
        type: 'noul',
        instructions: `Does the text explicitly say that «${task.owner}» is the one who will do this task: «${task.title}»? A speaker label of the person who takes the task counts.`,
      }
    }
    if (task.deadline) {
      questions[`deadline_${index}`] = {
        type: 'noul',
        instructions: `Does the text explicitly say that the task «${task.title}» must be done by this time: «${task.deadline}»? A date given for a different task or event does not count.`,
      }
    }
  })
  if (Object.keys(questions).length === 0) return protocol

  const answers = await ask(text, questions, config, signal)
  const tasks = protocol.tasks.map((task, index): Task => {
    const checked: Task = { title: task.title }
    if (task.quote) checked.quote = task.quote
    if (task.owner && answers[`owner_${index}`] >= EVIDENCE_THRESHOLD) checked.owner = task.owner
    if (task.deadline && answers[`deadline_${index}`] >= EVIDENCE_THRESHOLD) {
      checked.deadline = task.deadline
      if (task.due) checked.due = task.due
    }
    return checked
  })
  return { summary: protocol.summary, tasks }
}
