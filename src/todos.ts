import type { Plugin } from "@opencode/plugin/tui"

export type TodoStatus = "pending" | "in_progress" | "completed" | "cancelled"

export type Todo = {
  readonly content: string
  readonly status: TodoStatus
}

type Messages = ReturnType<Plugin.Context["data"]["session"]["message"]["list"]>
type Message = Messages[number]
type AssistantMessage = Extract<Message, { type: "assistant" }>
type ToolPart = Extract<AssistantMessage["content"][number], { type: "tool" }>

export type TodoCounts = {
  readonly total: number
  readonly pending: number
  readonly in_progress: number
  readonly completed: number
  readonly cancelled: number
}

/** Valid statuses, also the single source of truth for `isTodoStatus`. */
const STATUSES: readonly TodoStatus[] = ["pending", "in_progress", "completed", "cancelled"]

/** Rendering order: what is being worked on first, finished work last. */
const STATUS_ORDER: Readonly<Record<TodoStatus, number>> = {
  in_progress: 0,
  pending: 1,
  completed: 2,
  cancelled: 3,
}

function isTodoStatus(value: unknown): value is TodoStatus {
  return typeof value === "string" && STATUSES.includes(value as TodoStatus)
}

/** Narrows one entry of a `todos` array, dropping anything malformed. */
function parseTodo(value: unknown): Todo | undefined {
  if (typeof value !== "object" || value === null) return undefined
  const { content, status } = value as Record<string, unknown>
  if (typeof content !== "string" || !isTodoStatus(status)) return undefined
  return { content, status }
}

/** Tool input may arrive as a partial JSON string while it is still streaming. */
function parseJson(value: string): unknown {
  try {
    return JSON.parse(value)
  } catch {
    return undefined
  }
}

function todosField(value: unknown): unknown[] | undefined {
  if (typeof value !== "object" || value === null) return undefined
  const todos = (value as Record<string, unknown>).todos
  return Array.isArray(todos) ? todos : undefined
}

/** Returns the valid todos of a finished `todowrite` part, or `undefined` if it carries none. */
function todosFromPart(part: ToolPart): Todo[] | undefined {
  const { state } = part
  if (state.status === "error") return undefined
  const raw = typeof state.input === "string" ? (parseJson(state.input) as unknown) : state.input
  const metadata = "metadata" in state ? state.metadata : undefined
  // Prefer the tool input and fall back to the persisted metadata copy.
  const candidate = (todosField(raw) ?? todosField(metadata)) as unknown[] | undefined
  if (!candidate) return undefined
  return candidate.flatMap((item) => {
    const todo = parseTodo(item)
    return todo ? [todo] : []
  })
}

/** Scans newest-first and returns the todos of the most recent valid `todowrite` part. */
function latestTodos(messages: readonly Message[]): Todo[] | undefined {
  for (const message of messages.toReversed()) {
    if (message.type !== "assistant") continue
    for (const part of message.content.toReversed()) {
      if (part.type !== "tool" || part.name !== "todowrite") continue
      const todos = todosFromPart(part)
      if (todos) return todos
    }
  }
  return undefined
}

/**
 * Reads the newest `todowrite` call in the transcript. Messages after the
 * session revert point are ignored, matching the built-in todo sidebar.
 */
export function extractTodos(messages: readonly Message[], revertMessageID?: string): Todo[] {
  const revertIndex = revertMessageID ? messages.findIndex((message) => message.id === revertMessageID) : -1
  const scoped = revertIndex >= 0 ? messages.slice(0, revertIndex + 1) : messages
  return latestTodos(scoped) ?? []
}

export function countTodos(todos: readonly Todo[]): TodoCounts {
  // Mutable accumulator that happens to match `TodoCounts`; `total` is derived.
  const counts = { total: todos.length, pending: 0, in_progress: 0, completed: 0, cancelled: 0 }
  for (const todo of todos) counts[todo.status]++
  return counts
}

/** In progress first, then pending, then completed and cancelled, keeping transcript order. */
export function sortTodos(todos: readonly Todo[]): Todo[] {
  return [...todos].sort((a, b) => STATUS_ORDER[a.status] - STATUS_ORDER[b.status])
}

/** Caps the rendered rows so an expanded list never fills the screen. A non-positive cap means no cap. */
export function limitTodos(todos: readonly Todo[], maxRows: number): { rows: Todo[]; hidden: number } {
  if (maxRows <= 0 || todos.length <= maxRows) return { rows: [...todos], hidden: 0 }
  return { rows: todos.slice(0, maxRows), hidden: todos.length - maxRows }
}
