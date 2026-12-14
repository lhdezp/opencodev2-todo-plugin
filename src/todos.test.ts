import assert from "node:assert/strict"
import { test } from "node:test"
import { countTodos, extractTodos, limitTodos, sortTodos } from "./todos.ts"

type AnyMessage = Parameters<typeof extractTodos>[0][number]

const tool = (todos: unknown, status = "completed") =>
  ({ type: "tool", id: "call", name: "todowrite", state: { status, input: { todos } } }) as unknown as AnyMessage
const assistant = (id: string, content: unknown[]) => ({ id, type: "assistant", content }) as unknown as AnyMessage
const user = (id: string) => ({ id, type: "user", content: [] }) as unknown as AnyMessage

const todos = [
  { content: "a", status: "completed" },
  { content: "b", status: "in_progress" },
  { content: "c", status: "pending" },
]

test("reads the newest todowrite call", () => {
  assert.deepEqual(
    extractTodos([assistant("m1", [tool(todos)])]).map((todo) => todo.content),
    ["a", "b", "c"],
  )
  assert.deepEqual(
    extractTodos([
      assistant("m1", [tool(todos)]),
      assistant("m2", [tool([{ content: "z", status: "pending" }])]),
    ]).map((todo) => todo.content),
    ["z"],
  )
})

test("ignores other tools and user messages", () => {
  assert.deepEqual(
    extractTodos([user("u1"), assistant("m1", [{ type: "tool", name: "bash", state: { status: "completed", input: {} } }])]),
    [],
  )
})

test("handles an empty list and malformed entries", () => {
  assert.deepEqual(extractTodos([assistant("m1", [tool(todos)]), assistant("m2", [tool([])])]), [])
  assert.deepEqual(
    extractTodos([
      assistant("m1", [
        tool([
          { content: "ok", status: "pending" },
          { content: "bad", status: "nope" },
        ]),
      ]),
    ]),
    [{ content: "ok", status: "pending" }],
  )
})

test("skips streaming input and uses the previous call", () => {
  assert.deepEqual(
    extractTodos([
      assistant("m1", [tool(todos)]),
      assistant("m2", [
        { type: "tool", name: "todowrite", state: { status: "streaming", input: '{"todos":[{"content":"x"' } },
      ]),
    ]).map((todo) => todo.content),
    ["a", "b", "c"],
  )
})

test("stops at the session revert point", () => {
  assert.deepEqual(
    extractTodos(
      [assistant("m1", [tool(todos)]), assistant("m2", [tool([{ content: "z", status: "pending" }])])],
      "m1",
    ).map((todo) => todo.content),
    ["a", "b", "c"],
  )
})

test("orders, counts and caps rows", () => {
  const sorted = sortTodos([
    { content: "done", status: "completed" },
    { content: "later", status: "pending" },
    { content: "now", status: "in_progress" },
    { content: "gone", status: "cancelled" },
  ])
  assert.deepEqual(sorted.map((todo) => todo.content), ["now", "later", "done", "gone"])
  assert.deepEqual(countTodos(sorted), { total: 4, pending: 1, in_progress: 1, completed: 1, cancelled: 1 })
  assert.deepEqual(limitTodos(sorted, 2), { rows: sorted.slice(0, 2), hidden: 2 })
  assert.deepEqual(limitTodos(sorted, 0).hidden, 0)
})

test("keeps transcript order within the same status", () => {
  const same = [
    { content: "first", status: "pending" },
    { content: "second", status: "pending" },
  ] as const
  assert.deepEqual(sortTodos(same).map((todo) => todo.content), ["first", "second"])
})

test("reads todos from metadata and from JSON string input", () => {
  const metadataOnly = {
    type: "tool",
    id: "call",
    name: "todowrite",
    state: { status: "completed", input: {}, metadata: { todos } },
  } as unknown as AnyMessage
  const jsonInput = {
    type: "tool",
    id: "call",
    name: "todowrite",
    state: { status: "completed", input: JSON.stringify({ todos }) },
  } as unknown as AnyMessage
  assert.deepEqual(extractTodos([assistant("m1", [metadataOnly])]), todos)
  assert.deepEqual(extractTodos([assistant("m1", [jsonInput])]), todos)
})

test("follows model edits, completions and new tasks from a later call", () => {
  const first = [
    { content: "write parser", status: "in_progress" },
    { content: "legacy cleanup", status: "pending" },
  ]
  const second = [
    { content: "write parser", status: "completed" },
    { content: "legacy cleanup", status: "cancelled" },
    { content: "document options", status: "pending" },
    { content: "write parse", status: "completed" },
  ]
  const reads = extractTodos([
    assistant("m1", [tool(first)]),
    assistant("m2", [tool(second)]),
  ])
  // The panel mirrors the newest todowrite: edited content, new statuses and added rows.
  assert.deepEqual(reads, second)
})

test("an empty write clears the list for the model too", () => {
  assert.deepEqual(
    extractTodos([assistant("m1", [tool(todos)]), assistant("m2", [tool([])])]),
    [],
  )
})

test("ignores a failed todowrite call", () => {
  const failed = {
    type: "tool",
    id: "call",
    name: "todowrite",
    state: { status: "error", input: { todos } },
  } as unknown as AnyMessage
  assert.deepEqual(extractTodos([assistant("m1", [failed])]), [])
})
