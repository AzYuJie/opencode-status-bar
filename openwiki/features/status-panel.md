---
type: status-panel
title: Status Panel Rendering
description: How the sidebar panel renders its two states, adapts theme colors by desaturation, measures CJK-aware text widths, drives animations, and degrades balance rows gracefully under narrow widths.
tags: [rendering, layout, theme, cjk, animation, battery]
verified:
  - by: openwiki/0.6.0
    at: 2026-09-28T11:14:57.805Z
sources:
  - id: openwiki-source-23775c3de52f3ab95a13cb8b
    resource: repo://README.md
  - id: openwiki-source-74e011392219e538e9b7ed42
    resource: repo://src/dialogs.tsx
  - id: openwiki-source-4a7f3aa41c82aa0ebde166f3
    resource: repo://src/index.tsx
generated: { by: "opencode", at: "2026-09-28T11:14:57.805Z" }
---

The panel is an OpenTUI/Solid component appended to the host sidebar. Its rendering rules encode several deliberate product decisions: it must look native next to opencode's own sidebar sections, it must survive arbitrary terminal widths without losing data, and every animation must be individually switchable.

## Two-state exclusive rendering

The panel renders exactly one of two layouts, never both — the collapsed/expanded branch is a single `Show` with a fallback, which fixed an earlier bug where the collapsed state showed a duplicate clock and arrow:

```
expanded:  ▼ 21:15 ····· ▰▰▰▰▱ 81% · ⇄87%    ← title row (3 click zones)
           • DeepSeek            ¥535.72      ← balance rows
           ─────────────────────
           ∑ 用量       今日 1.2M tok         ← usage row (opens dialog)
           ≡ 子代理    ◆ 2 ● 1 ✕ 0           ← subagent row (when active)

collapsed: ▶ 21:15 · ●●●●● · ⇄87% · ⧗2run    ← health constellation summary
```

The expanded title row is split into three mouse zones: the `▼ HH:mm` cluster toggles collapse, the battery cluster is passive, and `⇄ hitRate%` opens the cache dialog. Collapse state is persisted through the host plugin storage (`panel` store), so it survives restarts. repo://src/index.tsx#L655-L714, repo://src/index.tsx#L922

The collapsed summary shows one health dot per configured provider (colored by graded usage health) plus cache hit rate and running-subagent count. repo://src/index.tsx#L579-L587, repo://src/index.tsx#L666-L682

## Theme adaptation by desaturation

Colors come from the host's resolved theme, but are *not* used raw: `paletteOf` maps theme tokens through `desaturateTo` with a maximum saturation of 0.28, so the panel stays visually quiet next to opencode's native panels regardless of how saturated the user's theme is. The desaturator parses hex or numeric RGB (normalizing 0-1 vs 0-255 scales) and binary-searches a blend toward the color's luma until saturation fits; unparsable tokens fall back to a muted built-in palette. repo://src/index.tsx#L52-L135

## CJK-aware width math

Because labels mix CJK and Latin text, layout never uses string length: `charColumns` classifies code points by Unicode range (CJK blocks, fullwidth forms, emoji ranges → 2 columns; control/unassigned → 0; else 1), and `visualWidth` sums them. Overlong provider names are truncated head-preserving with a trailing ellipsis at 14 columns (`NAME_MAX`), and right-aligned values are padded using visual width so columns stay aligned with Chinese labels. The dialogs duplicate a minimal version of this logic to avoid a circular dependency. repo://src/index.tsx#L29-L50, repo://src/index.tsx#L794-L808, repo://src/dialogs.tsx#L588-L621

## Battery reading

Battery state is read cross-platform with layered fallbacks:

| Platform | Primary | Fallback |
|----------|---------|----------|
| macOS | `ioreg -rn AppleSmartBattery` (ExternalConnected + capacity ratio) | `pmset -g batt` text parsing |
| Linux | `/sys/class/power_supply/BAT*/capacity` + `status` | none |
| Windows | `Get-CimInstance Win32_Battery` via PowerShell | none |

Charging is defined as "plugged in" rather than strictly "charging": on macOS, `ExternalConnected` covers optimized-charging hold states where `IsCharging` reads No (matching sketchybar's semantics); Windows cannot distinguish the hold state at all, so any non-discharging status counts. Every command carries a 5s timeout, and any failure degrades to `percent: null` (rendered as `--`) without touching the rest of the panel. repo://src/index.tsx#L158-L236

Polling runs every 5 seconds (15s on Windows, where spawning PowerShell is expensive) so unplugging is noticed quickly. Battery color: charging or ≥50% green, 20-49% yellow, <20% red; while charging, the meter itself blinks between its graded color and the accent blue. repo://src/index.tsx#L452-L460, repo://src/index.tsx#L600-L604, repo://src/index.tsx#L692-L704

## Animation system

Four independent animation channels, each a tiny phase signal flipped by an interval, each gated by its own config switch (`animations.*.enabled/intervalMs`):

- **alert** (600ms): breathing on balance rows whose health is `alert` — phase 1 dims the row to the muted color;
- **charging** (1200ms): battery meter blink described above;
- **clock** (2000ms): the `HH:mm` colon alternates between text and muted color;
- **spinner** (80ms): 10-frame braille spinner during manual balance refresh.

All timers are cleared in `onCleanup`; with animations disabled the intervals are simply never created. repo://src/index.tsx#L606-L618, repo://src/index.tsx#L825-L836

## Width-adaptive degradation

The panel measures its actual rendered width (`MIN_PANEL_WIDTH` 20, default 26) and the balance row builds its value text through a strictly ordered degradation chain — numbers are never lost, only decoration:

```
build(5)  19% ▰▰▱▱▱ 27% ▰▰▱▱▱ · 2h46m   full meters
build(3)  19% ▰▱ 27% ▰▱ · 2h46m          3-cell meters
build(0)  19% 27% · 2h46m                percentages only
drop-first 27% ▰▱▱▱▱ · 2h46m             multi-window: keep last window
char-trim …29% · 2h46m                   trim from left, keep right edge
```

The available width subtracts the fixed chrome (4 columns), the truncated provider name, and one separator; the countdown suffix survives every stage. repo://src/index.tsx#L417-L419, repo://src/index.tsx#L843-L888, repo://README.md#L261-L271

## Subagent and usage rows

The subagent row appears only when entries exist, showing a fixed neon icon grammar — `◆ n` running (cyan), `● n` done (sky blue), `✕ n` error (yellow) — with the icon group's width computed from the same visual-width math to right-align it. The usage row shows today's total token consumption and opens the usage dialog; a divider separates it from the balance block only when both sections are visible. repo://src/index.tsx#L731-L760, repo://src/index.tsx#L772-L788
