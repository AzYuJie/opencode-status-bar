---
type: quickstart
title: Quickstart
description: What opencode-status-bar is, how to install and update it, the mandatory verification commands, and a task-routing map into the rest of this wiki.
tags: [quickstart, onboarding, installation, overview]
verified:
  - by: openwiki/0.6.0
    at: 2026-09-28T11:14:57.805Z
sources:
  - id: openwiki-source-8037e2358a2c4f9b2c722a11
    resource: repo://AGENTS.md
  - id: openwiki-source-a161dd9199974f65a404baf2
    resource: repo://install.mjs
  - id: openwiki-source-23775c3de52f3ab95a13cb8b
    resource: repo://README.md
  - id: openwiki-source-2b68006c6421e01c95988dcc
    resource: repo://src/config.ts
generated: { by: "opencode", at: "2026-09-28T11:14:57.805Z" }
---

**opencode-status-bar** is an OpenCode TUI plugin that appends a quota dashboard to the sidebar: clock, battery meter, cache hit rate, per-provider API balances, subagent monitoring, and cross-model usage statistics — all in a borderless style matching opencode's native sidebar sections. repo://README.md#L1-L27

## Install

```bash
opencode plugin opencode-status-bar
```

or manually add the plugin to `~/.config/opencode/tui.jsonc`:

```jsonc
{ "$schema": "https://opencode.ai/tui.json", "plugin": ["opencode-status-bar"] }
```

The npm package also ships a `bin` command (`opencode-status-bar` → `install.mjs`) that performs the same registration: it merges the spec into `tui.jsonc`'s `plugin` array and appends to an existing `opencode.jsonc`'s `plugins`. Restart opencode afterwards. repo://README.md#L30-L45, repo://install.mjs#L60-L103

## Update (important)

opencode caches plugins at `~/.cache/opencode/packages/<name>@<range>/` and keeps using the cached copy — `npm install -g` updates do **not** reach the TUI. The update procedure:

```bash
mv ~/.cache/opencode/packages/opencode-status-bar@latest ~/.Trash/
# restart opencode — it re-fetches the newest version from the registry
```

repo://README.md#L47-L56

## Interacting with the panel

| Action | Effect |
|--------|--------|
| Click `▼ HH:mm` | Collapse/expand the panel (persisted across restarts) |
| Click `⇄ 87%` | Cache detail dialog (hit rate, token breakdown, savings) |
| Click `∑ 用量` | Usage dialog (metrics + per-model table, today/7d/30d) |
| Click `◆ task` row | Subagent list dialog; click a row to open that child session |
| Click a balance row | Manual refresh of that provider |
| esc / click mask | Close dialog |

repo://README.md#L58-L69

## Developing in this repository

```bash
npm install
npm run typecheck && npm run build   # mandatory gate before any commit
```

Version bumps are mandatory with every code change (`patch`/`minor`/`major`), applied to `package.json` and regenerated into `src/_version.ts` via `npm run version` — both files in the same commit. To see a TUI change: build, clear the plugin cache (above), restart opencode. repo://AGENTS.md#L7-L45

Configuration lives in `~/.config/opencode/status-bar.jsonc` (optional, fully defaulted). repo://src/config.ts#L62-L108

## Where to read next

| If you want to… | Read |
|------------------|------|
| Understand the overall plugin/host contract | [Plugin Architecture](/openwiki/architecture/plugin-architecture.md) |
| Change how the panel looks or degrades | [Status Panel Rendering](/openwiki/features/status-panel.md) |
| Add or debug a provider balance script | [Balance Provider Queries](/openwiki/features/balance-providers.md) |
| Touch subagent tracking or persistence | [Subagent Monitoring](/openwiki/features/subagent-monitoring.md) |
| Work on usage or cache statistics | [Usage Statistics](/openwiki/features/usage-statistics.md) · [Cache Statistics](/openwiki/features/cache-statistics.md) |
| Ship a release or touch the installer | [Build and Distribution](/openwiki/architecture/build-and-distribution.md) |
| Tune every config field | [Configuration Reference](/openwiki/reference/configuration.md) |
| Verify a change or debug a misbehavior | [Testing and Debug](/openwiki/operations/testing-and-debug.md) |
