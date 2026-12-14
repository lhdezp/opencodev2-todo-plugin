# opencodev2-todo-plugin

A compact, collapsible task list for the OpenCode v2 TUI. It mirrors the newest
`todowrite` call of the current session above the prompt, with **no model-context
cost**: it is a TUI-only plugin, so it never appends anything to a request.

```
▾ Tasks ◐1 ○2 ✓3/7 ✕1                        guard off
  ◐ Fix the failing test
  ○ Update the README
  ○ Ship the release
  ✓ Write the parser
  ✓ Add fixtures
  ✕ Legacy cleanup
```

## Task management

The plugin is a viewer, not an editor: the **model owns the list**. Every time
the agent calls `todowrite` the panel switches to that newest call, so the model
can complete, cancel, edit or add tasks as work progresses. Clearing the list
(`todos: []`) hides the rows too.

What the panel reflects:

| Model action                        | Panel behaviour                              |
| ----------------------------------- | -------------------------------------------- |
| marks a task `completed`            | glyph turns into `✓` and the row dims        |
| marks a task `cancelled`            | glyph turns into `✕`, text is struck through |
| edits a task's `content`            | the row shows the new text                   |
| adds a task                         | a new row appears in the right group         |
| moves a task to `in_progress`       | row moves to the top of the list             |
| writes an empty list                | rows disappear, compact empty state remains  |

Streaming or failed `todowrite` calls are ignored: the panel keeps the last
complete list instead of flickering with partial JSON.

## How it works

- The TUI reads the session transcript through the plugin data API and finds the
  last valid `todowrite` call, honouring the session revert point.
- Only rendered rows are derived in the TUI process. Nothing is injected into
  the model context.
- Status is encoded with glyphs and theme colours:

  | Status      | Glyph | Colour             |
  | ----------- | ----- | ------------------ |
  | in progress | `◐`   | warning / yellow   |
  | pending     | `○`   | muted              |
  | completed   | `✓`   | success / green    |
  | cancelled   | `✕`   | faint, struck out  |

- Rows are ordered in progress → pending → completed → cancelled.
- Click the header to expand or collapse. State is persisted per session.

## Scrolling with the mouse

The list is a native scroll box, so it needs no keys and no extra bindings:

- **Wheel over the list** scrolls it.
- **Drag the scrollbar** on the right edge of the list.
- When everything fits, no scrollbar is drawn.
- `maxRows` caps how many rows are visible before scrolling starts; `maxRows: 0`
  removes the cap and disables scrolling.

## Requirements

- OpenCode `2.4.x` (TUI).
- Enable the experimental native todo tool in `~/.config/opencode/opencode.json`:

  ```json
  {
    "experimental": { "todo": true }
  }
  ```

  The agent then has the `todowrite` tool available and writes the list that
  this plugin displays.

## Install

Add the plugin to `~/.config/opencode/cli.json` (CLI/TUI-only plugins live here,
not in `opencode.json`):

```json
{
  "plugins": [
    "-opencode.sidebar.todo",
    {
      "package": "/absolute/path/to/opencodev2-todo-plugin",
      "options": {
        "placement": "composer",
        "maxRows": 6
      }
    }
  ]
}
```

`-opencode.sidebar.todo` disables the built-in sidebar list so there is only one
task list. Remove that line if you prefer the native sidebar in addition.

The package must expose `./tui`; this repo's `package.json` already does:

```json
{ "exports": { "./tui": "./src/tui.tsx" } }
```

## Options

| Option          | Default    | Description                                                        |
| --------------- | ---------- | ------------------------------------------------------------------ |
| `placement`     | `composer` | `composer` (above prompt), `sidebar`, or `both`.                    |
| `maxRows`       | `6`        | Visible rows before the list scrolls; `0` shows everything.         |
| `keybindToggle` | none       | Keybind that shows/hides the widget (also in the palette).          |
| `keybindExpand` | none       | Keybind that expands/collapses the list (also in the palette).      |
| `keybindGuard`  | none       | Keybind that toggles the plan guard (also in the palette).          |

## Commands

All commands are in the command palette (`ctrl+p`) under the `Todo` group:

- **Toggle task list** — hide or show the widget for the current session.
- **Expand or collapse task list** — switch between the header and the rows.
- **Toggle plan guard** — flip the global guard preference.

## Plan guard

The header shows `guard off` (default) or `guard on`. Click it, use the command
palette, or bind `keybindGuard`. The preference is global and persisted.

Be aware of its scope: a TUI-only plugin cannot block a tool call, so the guard
does not itself disable `todowrite`. It mirrors a preference; to actually stop
the agent from writing tasks automatically, restrict the tool where the agent is
defined:

```yaml
# agent frontmatter
tools:
  todowrite: false
```

The plugin keeps displaying whatever the transcript already contains.

## Development

```sh
pnpm install
pnpm typecheck
pnpm test
```

## Limitations

- Compaction can drop the `todowrite` part from the visible transcript; the
  widget then shows nothing until the next `todowrite` call.
- The plugin only reads the transcript — it never stores the task list itself
  (that keeps it at zero token cost).
- Rows are single-line and truncated to the panel width.
