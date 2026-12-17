---
type: balance-providers
title: Balance Provider Queries
description: The balances script protocol — per-provider request definitions with extractor functions, environment variable substitution, the text/usage/windows return protocol, health grading, and failure retention.
tags: [balance, providers, http, health-grading, configuration]
verified:
  - by: openwiki/0.6.0
    at: 2026-09-28T11:14:57.805Z
sources:
  - id: openwiki-source-23775c3de52f3ab95a13cb8b
    resource: repo://README.md
  - id: openwiki-source-4a7f3aa41c82aa0ebde166f3
    resource: repo://src/index.tsx
generated: { by: "opencode", at: "2026-09-28T11:14:57.805Z" }
---

The balance system turns user-authored JavaScript snippets in `status-bar.jsonc` into live provider rows in the panel: each row shows either a monetary balance or a quota usage meter, colored by health. There is no built-in provider list — every provider, from DeepSeek to MiniMax, is expressed through one uniform script protocol.

## The balances script protocol

Each entry in the `balances[]` config array has two fields: `provider` (display name) and `script` (a JS expression evaluated into a `{ request, extractor }` object):

```
({ request: { url, method?, headers?, body? },
   extractor: function(response) { ... } })
```

repo://src/index.tsx#L263-L295, repo://README.md#L128-L155

Execution happens in `executeBalanceScript`:

- The script string is evaluated with the `Function` constructor — chosen over `eval` for a cleaner scope — and rejected unless it yields both a `request` and an `extractor` function.
- All string values inside `request` go through `${VAR}` environment-variable substitution before the fetch (missing variables become empty strings); scripts can also read `process.env` directly at extractor time.
- The fetch is wrapped in an `AbortController` with a 15-second timeout so a hung API cannot freeze status-bar updates.
- Non-2xx responses throw immediately (rate limits, 5xx), so error bodies are never fed to the extractor where they could be misparsed as data.

repo://src/index.tsx#L374-L411

## Extractor return protocol

The extractor receives the parsed JSON and may return one of three shapes:

| Return | Meaning | Panel effect |
|--------|---------|--------------|
| `string` | Plain text (e.g. `"$12.34"`) | Displayed as-is, always success-green; no meter, no health grading |
| `{ text, usage, resetIn? }` | Single usage window, `usage` clamped to 0-1 | 5-cell meter + health color + dynamic countdown |
| `{ text, windows: [{ usage, resetInMs? }] }` | Multiple windows (e.g. MiniMax/Kimi 5h + 7d) | Compressed single row; windows take precedence over flat `usage` |

repo://src/index.tsx#L275-L343, repo://README.md#L157-L198

Health grading (`healthOf`) takes the *maximum* usage across all windows and compares it against configured thresholds (default warn 0.7, alert 0.9). The countdown, when shown, is the *nearest* reset across windows, and it is dynamic: the stored `resetInMs` is anchored at fetch time and recomputed against the current clock each render. repo://src/index.tsx#L249-L257, repo://src/index.tsx#L308-L314, repo://src/index.tsx#L843-L888

## Refresh model

Queries are event-driven, never polled:

- One immediate refresh of all providers fires on mount (if any are configured).
- A trailing-edge debounce of 1.5s after `session.idle` refreshes all providers plus the usage tick — so refresh happens once per completed reply, not during streaming.
- Clicking a balance row triggers a row-level manual refresh with a spinner animation.

repo://src/index.tsx#L627-L636, repo://src/index.tsx#L535-L556

All providers are queried concurrently via `Promise.all`, guarded by a module-level `refreshing` flag. repo://src/index.tsx#L544-L556

## Failure retention policy

Per-provider failure handling mirrors the strategy of the pi balance-status plugin:

- If a query fails but a previous successful value exists (and wasn't itself an error state), that value is retained — the row never flickers to an error on transient failures.
- If no previous value exists, the row enters an error state displaying 限额满 (quota exhausted) and remains clickable for retry.
- Failures append a timestamped line to `/tmp/opencode-status-bar-debug.log`; config parse failures land in the same log.

repo://src/index.tsx#L519-L532, repo://src/index.tsx#L364-L372, repo://README.md#L273-L280

## Config loading

`readBalanceConfig` reads the same `status-bar.jsonc` file as the main config (stripping `//` line comments before `JSON.parse`), filters entries to those with string `provider` and `script` fields, and returns an empty list on any parse failure — the panel simply omits balance rows rather than crashing. repo://src/index.tsx#L345-L372

For the full vendor script templates (DeepSeek, Zhipu, MiniMax, Kimi) that have been verified against live APIs, see the README's copy-paste section. repo://README.md#L200-L259
