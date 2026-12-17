---
type: configuration-reference
title: Configuration Reference
description: Complete reference for ~/.config/opencode/status-bar.jsonc — section toggles, animation channels, health thresholds, subagent TTL, usage database path, and the balances array — with defaults and parsing-tolerance semantics.
tags: [configuration, jsonc, defaults, reference]
verified:
  - by: openwiki/0.6.0
    at: 2026-09-28T11:14:57.805Z
sources:
  - id: openwiki-source-2b68006c6421e01c95988dcc
    resource: repo://src/config.ts
  - id: openwiki-source-4a7f3aa41c82aa0ebde166f3
    resource: repo://src/index.tsx
  - id: openwiki-source-673db4734f44a6ee3a61eeec
    resource: repo://src/usage.ts
generated: { by: "opencode", at: "2026-09-28T11:14:57.805Z" }
---

All configuration lives in one optional file, `~/.config/opencode/status-bar.jsonc` (JSONC — `//` line comments are stripped before parsing; the directory respects `XDG_CONFIG_HOME`, or `%APPDATA%` on Windows). The file is optional: with no file, or with a file that fails to parse, the plugin runs entirely on defaults — only the balance rows are absent, since those require configured provider scripts. repo://src/index.tsx#L345-L352, repo://src/config.ts#L62-L108

## Full schema with defaults

```jsonc
{
  // Display section toggles
  "sections": {
    "clock": true,      // title-row clock (colon pulse)
    "battery": true,    // battery meter + percentage
    "cache": true,      // ⇄ cache hit rate (click opens dialog)
    "subagent": true,   // subagent monitoring row
    "usage": true       // usage statistics row (click opens dialog)
  },

  // Animation channels (each independently switchable; intervalMs = cycle length)
  "animations": {
    "alert":    { "enabled": true, "intervalMs": 600 },   // breathing on alert rows
    "charging": { "enabled": true, "intervalMs": 1200 },  // battery meter blink while charging
    "clock":    { "enabled": true, "intervalMs": 2000 },  // clock colon pulse
    "spinner":  { "enabled": true, "intervalMs": 80 }     // manual-refresh spinner
  },

  // Health grading thresholds (usage in 0-1)
  "thresholds": {
    "warning": 0.7,   // >= → yellow
    "alert": 0.9      // >= → red + breathing
  },

  // Subagent monitoring
  "subagent": {
    "ttlDays": 3      // record retention (0 = forever); access renews
  },

  // Usage statistics
  "usage": {
    // "dbPath": "/path/to/opencode.db"  // optional; auto-detected by default
  },

  // Provider balance queries (see the balance-providers page)
  "balances": [ /* { "provider": "...", "script": "..." } */ ]
}
```

repo://src/config.ts#L40-L51, repo://README.md#L75-L116

## Parsing tolerance

The reader is field-by-field defensive — every value is type-checked individually and invalid values silently keep their defaults:

- `animations.*.intervalMs` below 100 is rejected (falling back to default), preventing pathological timers;
- `thresholds.warning/alert` are clamped into 0-1;
- `subagent.ttlDays` must be ≥ 0 (0 meaning keep forever);
- `usage.dbPath` must be a non-blank string;
- unknown keys are ignored; any config present works partially.

The same tolerance applies to the `balances` array in a second reader: entries lacking a string `provider` and `script` are filtered out, and a wholly unparsable file yields an empty list. A parse failure appends a line to the debug log. repo://src/config.ts#L53-L104, repo://src/index.tsx#L354-L372

## Where each value takes effect

| Setting | Consumed by | Effect |
|---------|-------------|--------|
| `sections.*` | panel render | Toggles rows/cluster visibility; hidden sections also remove their click targets |
| `animations.*` | panel timers | Disabled channels never create their intervals |
| `thresholds.*` | balance rows, collapsed dots | Drives ok/warn/alert grading (max across windows) and the alert breathing trigger |
| `subagent.ttlDays` | SubagentTracker | Storage cleanup at tracker creation; access-based renewal |
| `usage.dbPath` | usage statistics | Overrides the `OPENCODE_DB` → XDG → default path chain |
| `balances[]` | balance query engine | One panel row per entry; script protocol in the balance-providers page |

repo://src/index.tsx#L436-L760, repo://src/index.tsx#L599-L618, repo://src/subagent.ts#L177, repo://src/usage.ts#L146-L154

## Defaults compatibility note

The config header comment records the compatibility contract: missing sections behave like v0.3 — defaults exist precisely so that an absent or partial file can never change behavior, only enrich it. repo://src/config.ts#L1-L5
