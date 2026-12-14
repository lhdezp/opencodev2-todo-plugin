import { Plugin } from "@opencode/plugin/tui"
import { TodoView, type ViewState } from "./view"

const PLACEMENTS = ["composer", "sidebar", "both"] as const
type Placement = (typeof PLACEMENTS)[number]

type PersistedView = Readonly<Record<"visible" | "open", Record<string, boolean>>>
type PersistedGuard = { enabled: boolean }

export default Plugin.define({
  id: "opencodev2.todo",
  setup(context) {
    const options = context.options
    const placement: Placement = PLACEMENTS.find((value) => value === options.placement) ?? "composer"
    const maxRows = Number.isFinite(options.maxRows) && options.maxRows >= 0 ? options.maxRows : 6
    const keybindToggle = typeof options.keybindToggle === "string" ? options.keybindToggle : undefined
    const keybindExpand = typeof options.keybindExpand === "string" ? options.keybindExpand : undefined
    const keybindGuard = typeof options.keybindGuard === "string" ? options.keybindGuard : undefined

    const [view, setView] = context.storage.store<PersistedView>("view", {
      initial: { visible: {}, open: {} },
    })

    // Global preference. Off by default: the panel follows `todowrite` normally.
    const [guard, setGuard] = context.storage.store<PersistedGuard>("planning_guard", {
      initial: { enabled: false },
    })

    const state = (sessionID: string): ViewState => ({
      visible: view.visible[sessionID] ?? true,
      open: view.open[sessionID] ?? true,
    })

    const write = (flag: keyof PersistedView, sessionID: string, value: boolean) => {
      void setView((draft) => {
        draft[flag][sessionID] = value
      }).catch(() => {})
    }

    const toggleVisible = (sessionID: string) => write("visible", sessionID, !state(sessionID).visible)
    const toggleOpen = (sessionID: string) => write("open", sessionID, !state(sessionID).open)

    const toggleGuard = () => {
      const next = !guard.enabled
      void setGuard((draft) => {
        draft.enabled = next
      }).catch(() => {})
      context.ui.toast.show({
        message: next ? "Plan guard on" : "Plan guard off",
        variant: "info",
        duration: 2000,
      })
    }

    const withSession = (run: (sessionID: string) => void) => {
      const route = context.ui.router.current()
      if (route.type !== "session") {
        context.ui.toast.show({ message: "Open a session to use the task list", variant: "info" })
        return
      }
      run(route.sessionID)
    }

    context.keymap.layer(() => ({
      mode: "global",
      commands: [
        {
          id: "todo.toggle",
          title: "Toggle task list",
          group: "Todo",
          palette: true,
          bind: keybindToggle,
          run: () =>
            withSession((sessionID) => {
              const next = state(sessionID).visible
              toggleVisible(sessionID)
              context.ui.toast.show({
                message: next ? "Task list hidden" : "Task list visible",
                variant: "info",
                duration: 2000,
              })
            }),
        },
        {
          id: "todo.expand",
          title: "Expand or collapse task list",
          group: "Todo",
          palette: true,
          bind: keybindExpand,
          run: () =>
            withSession((sessionID) => {
              const next = state(sessionID).open
              toggleOpen(sessionID)
              context.ui.toast.show({
                message: next ? "Task list collapsed" : "Task list expanded",
                variant: "info",
                duration: 2000,
              })
            }),
        },
        {
          id: "todo.guard.toggle",
          title: "Toggle plan guard",
          group: "Todo",
          palette: true,
          bind: keybindGuard,
          run: toggleGuard,
        },
      ],
    }))

    const cleanups: Array<() => void> = []

    const render = (sessionID: string, padding: number) => (
      <TodoView
        context={context}
        sessionID={sessionID}
        view={() => state(sessionID)}
        onToggle={() => toggleOpen(sessionID)}
        maxRows={maxRows}
        padding={padding}
        guardEnabled={guard.enabled}
        onGuardToggle={toggleGuard}
      />
    )

    if (placement === "composer" || placement === "both") {
      cleanups.push(
        context.ui.slot({
          append: "session.composer.top",
          render: (input) => render(input.sessionID, 2),
        }),
      )
    }

    if (placement === "sidebar" || placement === "both") {
      cleanups.push(
        context.ui.slot({
          append: "sidebar.content",
          render: (input) => render(input.sessionID, 1),
        }),
      )
    }

    return () => {
      for (const cleanup of cleanups) cleanup()
    }
  },
})
