import { For, Show, createMemo } from "solid-js"
import { TextAttributes, type RGBA } from "@opentui/core"
import type { Plugin } from "@opencode/plugin/tui"
import type { ResolvedTheme } from "@opencode/theme/tui"
import { countTodos, extractTodos, sortTodos, type Todo, type TodoStatus } from "./todos"

export type ViewState = {
  readonly visible: boolean
  readonly open: boolean
}

export type TodoViewProps = {
  readonly context: Plugin.Context
  readonly sessionID: string
  readonly view: () => ViewState
  readonly onToggle: () => void
  readonly maxRows: number
  readonly padding: number
  readonly guardEnabled: boolean
  readonly onGuardToggle: () => void
}

/** One chip of the collapsed summary row. */
type SummaryChip = {
  readonly status: TodoStatus
  readonly count: number
  readonly suffix: string
}

/**
 * Everything visual about a status lives in one table, so rows and summary
 * chips always agree on the glyph and color of each state.
 */
const STYLES: Readonly<
  Record<
    TodoStatus,
    {
      readonly glyph: string
      readonly color: (theme: ResolvedTheme) => RGBA
      readonly content: (theme: ResolvedTheme) => RGBA
      readonly attributes: number | undefined
    }
  >
> = {
  pending: {
    glyph: "○",
    color: (theme) => theme.text.muted,
    content: (theme) => theme.text.base,
    attributes: undefined,
  },
  in_progress: {
    glyph: "◐",
    color: (theme) => theme.text.feedback.warning.base,
    content: (theme) => theme.text.base,
    attributes: undefined,
  },
  completed: {
    glyph: "✓",
    color: (theme) => theme.text.feedback.success.base,
    content: (theme) => theme.text.muted,
    attributes: TextAttributes.DIM,
  },
  cancelled: {
    glyph: "✕",
    color: (theme) => theme.text.faint,
    content: (theme) => theme.text.muted,
    attributes: TextAttributes.STRIKETHROUGH,
  },
}

function TodoRow(props: { theme: () => ResolvedTheme; todo: Todo }) {
  // `theme` stays an accessor: reading it inside the JSX keeps the row
  // reactive when the theme changes.
  const style = () => STYLES[props.todo.status]

  return (
    <box flexDirection="row" gap={0} flexShrink={0} minWidth={0}>
      <text fg={style().color(props.theme())} flexShrink={0}>
        {style().glyph}
      </text>
      <text
        fg={style().content(props.theme())}
        attributes={style().attributes}
        flexGrow={1}
        minWidth={0}
        wrapMode="none"
        truncate
      >
        {" "}
        {props.todo.content}
      </text>
    </box>
  )
}

export function TodoView(props: TodoViewProps) {
  const theme = () => props.context.theme
  const state = () => props.view()
  const items = createMemo(() =>
    extractTodos(
      props.context.data.session.message.list(props.sessionID),
      props.context.data.session.get(props.sessionID)?.revert?.messageID,
    ),
  )
  const rows = createMemo(() => sortTodos(items()))
  const summary = createMemo((): SummaryChip[] => {
    const { in_progress, pending, completed, cancelled, total } = countTodos(items())
    return [
      { status: "in_progress" as const, count: in_progress, suffix: String(in_progress) },
      { status: "pending" as const, count: pending, suffix: String(pending) },
      { status: "completed" as const, count: completed, suffix: `${completed}/${total}` },
      { status: "cancelled" as const, count: cancelled, suffix: String(cancelled) },
    ].filter((chip) => chip.count > 0)
  })

  const isEmpty = () => rows().length === 0

  return (
    <Show when={state().visible}>
      <box
        flexDirection="column"
        flexShrink={0}
        border={true}
        borderStyle="single"
        borderColor={theme().border.base}
        paddingTop={isEmpty() ? 0 : 1}
        paddingBottom={isEmpty() ? 0 : 1}
        paddingLeft={props.padding + 1}
        paddingRight={2}
      >
        <box flexDirection="row" gap={1} flexShrink={0} onMouseDown={props.onToggle}>
          <text fg={theme().text.base}>{state().open ? "▾" : "▸"}</text>
          <text fg={theme().text.base}>Tasks</text>
          <For each={summary()}>
            {(chip) => (
              <text fg={STYLES[chip.status].color(theme())}>
                {STYLES[chip.status].glyph}
                {chip.suffix}
              </text>
            )}
          </For>
          <Show when={isEmpty()}>
            <text fg={theme().text.muted}>No tasks yet</text>
          </Show>
          <box flexGrow={1} flexShrink={1} />
          <text
            fg={props.guardEnabled ? theme().text.feedback.warning.base : theme().text.faint}
            onMouseDown={(event) => {
              event.stopPropagation()
              props.onGuardToggle()
            }}
          >
            {props.guardEnabled ? "guard on" : "guard off"}
          </text>
        </box>
        <Show when={state().open && !isEmpty()}>
          <box flexDirection="column" flexShrink={0} paddingLeft={2} marginTop={1}>
            <scrollbox
              flexShrink={0}
              scrollY={true}
              focusable={false}
              maxHeight={props.maxRows > 0 ? props.maxRows : undefined}
              verticalScrollbarOptions={{ showArrows: false }}
            >
              <box flexDirection="column" flexShrink={0}>
                <For each={rows()}>{(todo) => <TodoRow theme={theme} todo={todo} />}</For>
              </box>
            </scrollbox>
          </box>
        </Show>
      </box>
    </Show>
  )
}
