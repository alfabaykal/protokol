import type { Protocol, Task } from '../../shared/contract'

export const NO_TASKS_MESSAGE = 'Задачи на встрече не обсуждали.'

/**
 * После имени ответственного действие пишется со строчной: «Аня — подготовить макет».
 * Аббревиатуры в начале («API обновить») не трогаем.
 */
export function afterOwner(title: string): string {
  const [first = '', second = ''] = title
  const startsWithAcronym = second !== '' && second === second.toUpperCase() && second !== second.toLowerCase()
  return startsWithAcronym ? title : first.toLowerCase() + title.slice(first.length)
}

/** Задача одной строкой, как в примере из задания: «Аня — подготовить макет (срок: до среды)». */
export function taskLine(task: Task): string {
  const action = task.owner ? `${task.owner} — ${afterOwner(task.title)}` : task.title
  return task.deadline ? `${action} (срок: ${task.deadline})` : action
}

/** Протокол в Markdown: вставляется в мессенджер, трекер или письмо. */
export function toMarkdown(protocol: Protocol): string {
  const tasks = protocol.tasks.length > 0 ? protocol.tasks.map((task) => `- ${taskLine(task)}`).join('\n') : NO_TASKS_MESSAGE
  return `## Резюме встречи\n\n${protocol.summary}\n\n## Задачи\n\n${tasks}\n`
}

/** Одна задача без ответственного в Markdown. */
export function taskMarkdown(task: Task): string {
  return `- ${task.deadline ? `${task.title} (срок: ${task.deadline})` : task.title}\n`
}

/** Задачи одного человека в Markdown: чтобы переслать ему или забрать себе. */
export function ownerMarkdown(owner: string, tasks: Task[]): string {
  const own = tasks.filter((task) => task.owner === owner)
  const lines = own.map((task) => `- ${task.deadline ? `${task.title} (срок: ${task.deadline})` : task.title}`)
  return `**${owner}**\n\n${lines.join('\n')}\n`
}
