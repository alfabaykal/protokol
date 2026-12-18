import type { Protocol, Task } from '../../shared/contract'

export const NO_TASKS_MESSAGE = 'Задачи на встрече не обсуждали.'
export const NO_OWNER_TITLE = 'Без ответственного'

export interface TaskGroup {
  /** null — задачи, которые на встрече никто не взял. */
  owner: string | null
  tasks: Task[]
}

/**
 * Собирает задачи по исполнителям. Люди идут в том порядке, в каком впервые получили задачу,
 * внутри группы порядок встречи сохраняется. Задачи без ответственного стоят последними.
 */
export function groupTasks(tasks: Task[]): TaskGroup[] {
  const groups = new Map<string, Task[]>()
  const unassigned: Task[] = []
  for (const task of tasks) {
    if (!task.owner) {
      unassigned.push(task)
      continue
    }
    const own = groups.get(task.owner)
    if (own) own.push(task)
    else groups.set(task.owner, [task])
  }
  const result: TaskGroup[] = [...groups].map(([owner, own]) => ({ owner, tasks: own }))
  if (unassigned.length > 0) result.push({ owner: null, tasks: unassigned })
  return result
}

/** Задачи одной группы в Markdown: чтобы переслать человеку или забрать себе. */
export function groupMarkdown(group: TaskGroup): string {
  const lines = group.tasks.map((task) => `- ${task.deadline ? `${task.title} (срок: ${task.deadline})` : task.title}`)
  return `**${group.owner ?? NO_OWNER_TITLE}**\n\n${lines.join('\n')}\n`
}

/** Протокол в Markdown: вставляется в мессенджер, трекер или письмо. */
export function toMarkdown(protocol: Protocol): string {
  const tasks = protocol.tasks.length > 0 ? groupTasks(protocol.tasks).map(groupMarkdown).join('\n') : `${NO_TASKS_MESSAGE}\n`
  return `## Резюме встречи\n\n${protocol.summary}\n\n## Задачи\n\n${tasks}`
}
