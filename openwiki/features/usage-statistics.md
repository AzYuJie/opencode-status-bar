---
type: usage-statistics
title: Usage Statistics
description: Cross-model token usage statistics read directly from opencode's SQLite database — engine adaptation, path resolution, mtime composite caching, aggregation filter semantics, and the never-throw fallback status machine.
tags: [usage, sqlite, statistics, caching, degradation]
verified:
  - by: openwiki/0.6.0
    at: 2026-09-28T11:14:57.805Z
sources:
  - id: openwiki-source-74e011392219e538e9b7ed42
    resource: repo://src/dialogs.tsx
  - id: openwiki-source-4a7f3aa41c82aa0ebde166f3
    resource: repo://src/index.tsx
  - id: openwiki-source-673db4734f44a6ee3a61eeec
    resource: repo://src/usage.ts
generated: { by: "opencode", at: "2026-09-28T11:14:57.805Z" }
---

The usage feature aggregates token consumption across *all* historical sessions and models — not just the current one — by querying opencode's local SQLite database directly in read-only mode. The extraction semantics intentionally mirror cc-switch's `session_usage_opencode` implementation, but because the plugin runs inside the opencode process, it can query live at dialog-open time and needs none of cc-switch's sync-watermark/dedup machinery. repo://src/usage.ts#L1-L12

## Read-only SQLite access

Queries go through a thin `SqliteConn` interface with two engine adaptations, probed once:

1. **bun:sqlite** (primary — the opencode TUI runs on bun), opened with the all-lowercase `readonly` option;
2. **node:sqlite** `DatabaseSync` (Node 22.5+ fallback), opened with the camelCase `readOnly` option.

The require loader tries the global `require` (bun exposes it even under ESM), then `createRequire`. If neither engine exists, the feature reports `engine-missing` and everything else stays functional. repo://src/usage.ts#L79-L138

## Database path resolution

The path resolves through a priority chain shared with cc-switch: explicit `usage.dbPath` config → `OPENCODE_DB` env var (absolute, or relative to the data dir) → `XDG_DATA_HOME/opencode` → `~/.local/share/opencode/opencode.db`. opencode follows XDG on all platforms, so the default lands in the same place everywhere. repo://src/usage.ts#L140-L161

## Aggregation semantics

A single GROUP BY does the heavy lifting in-database, returning at most a few dozen model-level rows:

```sql
FROM message
WHERE time_created > ?
  AND json_extract(data, '$.role') = 'assistant'
  AND json_extract(data, '$.time.completed') IS NOT NULL
  AND (sum of all token fields) > 0
GROUP BY json_extract(data, '$.modelID')
```

Three filter decisions define the statistics' meaning, each aligned with cc-switch: only **assistant** messages count; only **completed** messages count (in-flight half-written messages are excluded); all-zero token messages are dropped. Reasoning tokens are folded into output. The row set is sorted by total descending and drives both the dialog's Top-N table and the totals. repo://src/usage.ts#L205-L272

The hit rate shown in the dialog uses the same formula as the cache feature — `read / (input + read + write)` — so the two views agree. repo://src/usage.ts#L263-L271

## Time windows

`today` starts at local-midnight of the current day; `7d`/`30d` are rolling windows from now. The window choice changes `sinceMs`, which is part of the cache key. repo://src/usage.ts#L23-L76

## Performance: three-layer defense

1. **mtime composite cache** — a per-window cache keyed by `dbPath:max(mtime(db), mtime(db-wal)):sinceMs`. Watching the WAL file matters: in WAL mode fresh commits land in `-wal` first, so a main-file-only check would miss writes. Unchanged data returns the cached stats without touching SQLite.
2. **Singleton connection** — one lazily-opened connection per path; a changed path closes and reopens; failures drop the connection for rebuild.
3. **One retry** — a failed query drops the connection and retries once on a fresh handle (self-healing against stale/bad connections), then gives up into the error status.

repo://src/usage.ts#L163-L204, repo://src/usage.ts#L287-L323

Measured cost of an uncached GROUP BY: ~91ms over 30k messages — acceptable because it only runs when the fingerprint changed. repo://src/usage.ts#L287-L290

## Never-throw status machine

`collectUsageStats` never throws. Every outcome maps to one of five statuses: `ok`, `empty` (no rows in window), `engine-missing`, `db-missing` (with the resolved path for the guidance text), or `query-error` (with the message). All error shapes carry zeroed totals, so the panel entry row renders `--` and the dialog shows a reason plus remediation hints (config `usage.dbPath` or `OPENCODE_DB`), with a click-to-retry on query errors. repo://src/usage.ts#L47-L58, repo://src/usage.ts#L274-L323, repo://src/dialogs.tsx#L681-L734

## Dialog behavior

`UsageDialog` owns its time-window state (default today) and calls `collectUsageStats` itself. Layout lessons are baked in: v2 uses native layout primitives (fixed-width cells + flex spacers) with zero ASCII padding — CJK width drift can shift things horizontally but cannot break rows, the v1 hand-padded bug. The detail table shows Top 10 models plus an aggregated "other models" row; metric labels render in a 2×2 grid rebuilt from fresh data objects on every stats change (an index-based `For` that captured values early once froze rows across window switches). repo://src/dialogs.tsx#L570-L679, repo://src/dialogs.tsx#L645-L660

The panel entry row shows the `today` window's total tokens (`Σ 用量  今日 1.2M tok`) recomputed on the usage tick; `fmtUsageTokens` adds a G tier since 30-day totals can exceed 1B. repo://src/index.tsx#L492-L496, repo://src/usage.ts#L325-L329
