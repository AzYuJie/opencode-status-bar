---
type: testing-and-debug
title: Testing and Debug
description: The verification workflow — typecheck and build gates, the /tmp debug log's event vocabulary, the STATUS_BAR_LANG override, and the plugin-cache refresh procedure required to actually see changes in the TUI.
tags: [testing, debugging, verification, logging]
verified:
  - by: openwiki/0.6.0
    at: 2026-09-28T11:14:57.805Z
sources:
  - id: openwiki-source-8037e2358a2c4f9b2c722a11
    resource: repo://AGENTS.md
  - id: openwiki-source-5b54a58d1b51cd490b0e7162
    resource: repo://package.json
  - id: openwiki-source-23775c3de52f3ab95a13cb8b
    resource: repo://README.md
  - id: openwiki-source-4a7f3aa41c82aa0ebde166f3
    resource: repo://src/index.tsx
  - id: openwiki-source-d3bcc3910ef1ab8c1564c012
    resource: repo://src/subagent.ts
  - id: openwiki-source-673db4734f44a6ee3a61eeec
    resource: repo://src/usage.ts
generated: { by: "opencode", at: "2026-09-28T11:14:57.805Z" }
---

This repository has no automated test suite. Its verification strategy is a mandatory compile gate plus a deliberately chatty debug log and a known restart/cache procedure for observing real behavior in the TUI. Every change relies on all three. repo://AGENTS.md#L39-L45

## The compile gate

Before any commit, both must pass:

```bash
npm run typecheck   # tsc --noEmit — proves types across the whole src tree
npm run build       # tsc + esbuild  — proves the Solid JSX pipeline still bundles
```

Both are required because they prove different things: tsc validates types but not the Solid/universal JSX compilation, while esbuild catches bundler-level breakage. The repository's collaboration rules make this gate non-negotiable, and note that TUI plugin changes additionally require restarting opencode before they can be observed. repo://AGENTS.md#L39-L45, repo://package.json#L27-L33

## The debug log

`/tmp/opencode-status-bar-debug.log` is the primary runtime observability surface. Several subsystems append timestamped lines to it:

| Prefix | Producer | Content |
|--------|----------|---------|
| *(none)* | plugin load | `TUI plugin loaded` — confirms the plugin was picked up at all |
| *(none)* | balance config | `config parse error: …` when status-bar.jsonc exists but fails to parse |
| *(none)* | balance queries | `balance error [provider]: …` per failed provider query |
| `[subagent]` | tracker | lifecycle events: creation, content parsing (`tool`/`status`/`sid`/`routed`), scan counts, bucket switches, session settlements, reconcile self-heals, zombie recycles, bootstrap preloads |

The subagent tracer deliberately excludes poll-source parsing lines from the log, since the 500ms poll would otherwise flood it. repo://src/index.tsx#L919-L920, repo://src/index.tsx#L364-L372, repo://src/index.tsx#L526-L528, repo://src/subagent.ts#L62-L68, repo://src/subagent.ts#L331-L355

A useful first diagnostic sequence after any change:

```bash
rm -f /tmp/opencode-status-bar-debug.log   # then restart opencode and interact
grep -E "loaded|config parse|balance error" /tmp/opencode-status-bar-debug.log
grep "\[subagent\]" /tmp/opencode-status-bar-debug.log | tail -30
```

Missing `TUI plugin loaded` means the plugin (or its updated version) isn't being loaded at all — usually the cache problem below.

## Language override for testing

The panel's language (Chinese vs. English labels) is detected from the system locale; setting `STATUS_BAR_LANG=zh` or `=en` in the environment forces one deterministically, which is how language-dependent rendering gets exercised on any machine. repo://src/index.tsx#L140-L152

## Observing changes: restart + cache refresh

Because opencode caches the installed plugin under `~/.cache/opencode/packages/<name>@<range>/` and keeps loading that copy, the edit-verify loop for TUI changes is:

1. `npm run build`
2. Remove the cache: `mv ~/.cache/opencode/packages/opencode-status-bar@latest ~/.Trash/`
3. Restart opencode (it re-fetches the newest version from the registry).

Skipping step 2 is the classic failure mode: the build succeeds but the TUI keeps showing the old bundle. repo://README.md#L47-L56, repo://AGENTS.md#L39-L45

## Data-layer verification without the TUI

The two data layers are importable pure modules and can be sanity-checked directly under tsx:

- `collectUsageStats("7d")` — prints status/totals; a `db-missing` status with the resolved path usually means an XDG or OPENCODE_DB surprise.
- `readStatusBarConfig(path)` — returns the effective merged config, useful for verifying JSONC edits.

The usage layer's own comments record its performance budget as a checkable fact: an uncached aggregation over 30k messages measured ~91ms, and anything dramatically slower in practice indicates the mtime cache is being defeated (e.g. a continuously-touching WAL). repo://src/usage.ts#L287-L290

## What is *not* verified automatically

Rendering (the OpenTUI reconciler constraints), battery readers (platform commands), and dialog interactions have no automated coverage; they are validated by the debug log plus manual inspection, which is why repository rules insist on the restart before declaring a TUI change done. repo://AGENTS.md#L39-L45
