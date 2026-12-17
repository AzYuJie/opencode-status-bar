---
type: plugin-architecture
title: Plugin Architecture
description: Dual-entry plugin design, the host Context surfaces the panel consumes, module decomposition, and the tick-driven reactive render loop of the opencode-status-bar TUI plugin.
tags: [architecture, opencode-plugin, tui, solid-js, reactivity]
verified:
  - by: openwiki/0.6.0
    at: 2026-09-28T11:14:57.805Z
sources:
  - id: openwiki-source-5b54a58d1b51cd490b0e7162
    resource: repo://package.json
  - id: openwiki-source-13ef3ba777df8b10cc559590
    resource: repo://src/cache.ts
  - id: openwiki-source-74e011392219e538e9b7ed42
    resource: repo://src/dialogs.tsx
  - id: openwiki-source-4a7f3aa41c82aa0ebde166f3
    resource: repo://src/index.tsx
  - id: openwiki-source-d9b845a7425932c3767a237e
    resource: repo://src/server.ts
  - id: openwiki-source-d3bcc3910ef1ab8c1564c012
    resource: repo://src/subagent.ts
  - id: openwiki-source-673db4734f44a6ee3a61eeec
    resource: repo://src/usage.ts
generated: { by: "opencode", at: "2026-09-28T11:14:57.805Z" }
---

opencode-status-bar is an opencode plugin that renders a quota dashboard — clock, battery, cache hit rate, provider balances, subagent activity, and usage statistics — as an extra section appended to the TUI sidebar. Its architecture is shaped by one fact: opencode loads plugins in two separate hosts, and only the TUI host can draw UI.

## Dual-entry plugin

The package defines two `Plugin.define` entries behind two export paths:

- `.` → `src/server.ts`: a stub whose `setup()` is empty. It exists purely so the package registers on the server-side plugin host (installation completeness), contributing no behavior.
- `./tui` → `src/index.tsx`: the real implementation, executed inside the opencode TUI (a bun process running OpenTUI/Solid).

repo://package.json#L7-L16, repo://src/server.ts#L1-L6, repo://src/index.tsx#L916-L932

## Plugin setup and host storage

The TUI plugin's `setup(ctx)` does three things: appends a debug-log line (load confirmation), creates two persistent stores in the host's plugin storage, and returns a UI slot that appends the panel component to the host's `sidebar.content` slot:

```
setup(ctx)
├─ ctx.storage.store("panel",    { initial: { open: true } })   // collapse state
├─ ctx.storage.store("subagent", { initial: { sessions: {} } }) // tracker persistence
└─ return ctx.ui.slot({ append: "sidebar.content",
                        render: () => <StatusBarPanel .../> })
```

repo://src/index.tsx#L916-L932

Because the slot render function closes over the two stores, the panel component receives both values and mutators and passes them onward (the panel store drives collapse/expand; the subagent store is the second persistence layer of the tracker). repo://src/index.tsx#L428-L434

## Host Context surfaces

The plugin consumes four distinct surfaces of the host `Context`:

| Surface | Used for |
|---------|----------|
| `ctx.ui.slot` | Appending the panel to `sidebar.content` |
| `ctx.ui.dialog.show` / `.set` / `.clear` | Hosting the three modal dialogs; the host draws the full-screen mask and centering, the plugin renders bare content |
| `ctx.ui.router` | Reading the current route (`session` view detection, `currentSessionID`); navigating to a subagent's child session |
| `ctx.storage.store` | Disk persistence for panel state and subagent entries (survives view switches, reloads, restarts) |
| `ctx.data` | In-memory session data cache: `session.get`, `session.message.list`, `session.status`, the event bus (`ctx.data.on`), and `location.model.list` for pricing |

repo://src/index.tsx#L483-L503, repo://src/dialogs.tsx#L233, repo://src/dialogs.tsx#L270-L276, repo://src/cache.ts#L49-L115

A subtlety: dialogs are hosted by `ctx.ui.dialog.show`, which resets dialog size back to medium — so the subagent dialog calls `ctx.ui.dialog.set({ size: "xlarge" })` *after* `show`, deliberately. repo://src/index.tsx#L558-L576

## Module decomposition

```
src/index.tsx      panel component, battery readers, balance query engine,
                   theme/color + CJK-width utilities, clock, plugin entry
src/config.ts      status-bar.jsonc reader (sections/animations/thresholds)
src/cache.ts       cache hit-rate stats   (depends on ctx.data)
src/usage.ts       usage statistics       (ctx-free; reads opencode.db directly)
src/subagent.ts    SubagentTracker        (ctx + injected persistence)
src/dialogs.tsx    CacheDialog / SubagentDialog / UsageDialog
src/_version.ts    generated version constant
```

The data layers differ in one important way: `cache.ts` computes from the host's in-memory data cache (needs `ctx`), while `usage.ts` is deliberately ctx-free and queries the on-disk SQLite database, so it can be called from anywhere. `subagent.ts` takes persistence as an injected `{ data, mutate }` object rather than reaching into host storage directly. repo://src/usage.ts#L1-L12, repo://src/subagent.ts#L56-L60, repo://src/index.tsx#L12-L16

Dialogs follow two data-flow styles: `CacheDialog` and `SubagentDialog` receive reactive accessors (`stats: () => CacheStats`, `entries: () => SubEntry[]`) so they re-render live as the parent's tick signals change, while `UsageDialog` owns its own window state and calls `collectUsageStats` itself given a `dbPath`. repo://src/dialogs.tsx#L228-L232, repo://src/dialogs.tsx#L633-L641

## Reactive render loop

The panel is a Solid component driven by "tick" signals: pure data functions are re-invoked inside `createMemo` that depends on a counter signal, so the data layer stays framework-agnostic.

Timers and triggers established on mount (all cleaned up in `onCleanup`):

| Driver | Interval / trigger | Feeds |
|--------|--------------------|-------|
| clock timer | 1s | `nowTick` (clock, countdown re-render) |
| battery polling | 5s (15s on win32 — PowerShell startup cost) | `battery` signal |
| animation timers | configurable (`alert` 600ms, `charging` 1200ms, `clock` 2000ms) | phase signals for breathing/blink/pulse |
| `session.step.ended`, `session.usage.updated`, `session.idle` events | event-driven | `cacheTick` → recompute cache stats |
| `session.idle` (trailing-edge debounce 1.5s) | event-driven | balance refresh + `usageTick` |
| `tracker.onChange` | tracker-internal | `sgTick` → subagent row re-render |

repo://src/index.tsx#L589-L650

Balance queries run immediately once on mount and are intentionally *not* polled: they refresh after each reply completes, debounced off `session.idle` so streaming turns don't trigger fetches. A module-level `refreshing` flag reentrancy-guards concurrent refreshes. repo://src/index.tsx#L514-L556

## OpenTUI rendering constraints

Two host-reconciler rules are load-bearing and documented at their violation sites:

- `text` nodes may only nest strings and `span`s; nesting `text`/`box` inside `text` triggers a `TextNodeRenderable.add` type rejection that crashes the TUI. Interactive rows are therefore laid out as `box` > `text`.
- Under universal Solid compilation, empty strings create orphan text nodes — `Show` fallbacks must render an empty `<box />` rather than `""`.

repo://src/dialogs.tsx#L318-L320, repo://src/dialogs.tsx#L308, repo://src/dialogs.tsx#L426

## Lifecycle and teardown

`onCleanup` in the panel clears every timer and unsubscribes every event handler, and calls `tracker.dispose()`, which flushes pending persistence before stopping the tracker's poll timer and unsubscribing its session-end handlers. repo://src/index.tsx#L641-L649, repo://src/subagent.ts#L603-L611
