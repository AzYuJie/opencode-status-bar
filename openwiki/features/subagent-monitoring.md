---
type: subagent-monitoring
title: Subagent Monitoring
description: The SubagentTracker — task-tool detection from message content, per-session event routing, four fallback layers (scan rebuild, 500ms polling, zombie recycle, startup self-heal), settle matching, and two-layer persistence with TTL.
tags: [subagent, tracker, persistence, events, fallbacks]
verified:
  - by: openwiki/0.6.0
    at: 2026-09-28T11:14:57.805Z
sources:
  - id: openwiki-source-74e011392219e538e9b7ed42
    resource: repo://src/dialogs.tsx
  - id: openwiki-source-d3bcc3910ef1ab8c1564c012
    resource: repo://src/subagent.ts
generated: { by: "opencode", at: "2026-09-28T11:14:57.805Z" }
---

The subagent feature watches for subagent spawns (task/delegate-style tool calls), tracks each child session's lifecycle and token usage, and survives every hostile condition a TUI plugin faces: missed events, view switches, plugin reloads, and full restarts. Its header comment calls itself the "three-fallback fix" version; in the current code there are four. repo://src/subagent.ts#L1-L17

## Detection: tool content in assistant messages

Subagent spawns are detected by parsing assistant-message content for tool entries whose name is in `SUBAGENT_TOOLS` — `task`, `subagent`, `delegate`, `call_omo_agent`. Each tool entry carries a state with `status`, `input` (agent name, prompt/description, background flag), and `metadata`, where the child `session_id` appears as early as the running state. The entry id is `tool:<contentId>`. repo://src/subagent.ts#L41, repo://src/subagent.ts#L79-L88, repo://src/subagent.ts#L345-L394

Status mapping has two non-obvious rules:

- `streaming`/empty status means "unknown" — event-flow sources simply wait for the next update; only `scan` converges it (running entries stale over 30 minutes are marked done heuristically).
- `error` status only updates an *existing* entry and never creates one — a failed tool call that never spawned a child must not appear as a row.
- A completed background task (`run_in_background: true`) is *not* done while its metadata confirms a child session — the tool finishing ≠ the agent finishing, so it stays running until the child session settles.

repo://src/subagent.ts#L357-L394

## Session-bucketed state with routing

All entries live in buckets keyed by the session that spawned them. The tracker keeps a `currentSid` bucket for the visible view; events carry `data.sessionID` and are routed precisely — a background task's events update the owning session's bucket (module-level cache, falling back to disk KV) without polluting the visible one. repo://src/subagent.ts#L317-L327, repo://src/subagent.ts#L575-L588

## The four fallback layers

Because the V2 real-time event stream has no part-level push (`session.message.content.updated` exists only on the persistence bus), discovery and refresh are deliberately poll-driven:

1. **Scan rebuild** — on plugin load and session switch, the tracker walks the session's message history and merges entries found there, so anything the events missed is recovered. Scan results are *never persisted* (heuristic state is re-derived after restart), and switching buckets preloads that session's persisted entries so timestamps stay faithful. repo://src/subagent.ts#L397-L440
2. **500ms polling** — a single interval drives discovery (`scanMessages` on the current session), data refresh (running entries' tokens/model from the child session), and the two fallbacks below. repo://src/subagent.ts#L511-L573
3. **Zombie recycle** — running entries with no sessionId, or whose child session no longer exists (KV-restored entries after restart), are force-closed as done after 30 minutes. repo://src/subagent.ts#L533-L541
4. **Startup self-heal** — for the first 30 seconds, every 2s: with no current session (home view), bootstrap-preload the most recently active bucket from KV; if a scan produced an empty view while KV holds data, force a re-preload. repo://src/subagent.ts#L516-L530

## Settle matching

When a child session ends (`session.idle` → done; `session.execution.failed`/`interrupted` → error), settlement waits 150ms for state sync to catch up, then matches the ended session to a tracker entry in priority order: exact `sessionId` match → normalized agent-name mutual-containment → the oldest running entry with no sessionId. Tokens/model are read from the child session after the delay. The same settlement runs cross-bucket when the child was spawned by a non-visible session (owner resolved via the child's `parentID`). repo://src/subagent.ts#L445-L509

## Merge and dedup semantics

`mergeEntry` protects timestamps: `startedAt` is set once at first creation and never overwritten (restores from KV keep sort order honest), and `endedAt` is stamped only on the first transition to a terminal status (repeated upserts of the same status keep the original, preventing scan refreshes from inflating elapsed time). A `sameEntry` shallow comparison short-circuits no-op upserts, preventing both useless re-renders and pointless disk writes. repo://src/subagent.ts#L263-L292

## Two-layer persistence

- **Layer 1 — module-level cache**: `globalEntryCache` (`Map<sessionId, Map<id, SubEntry>>`) lives outside any tracker instance, so component unmounts and tracker rebuilds don't lose in-flight state; `dispose` deliberately doesn't clear it. repo://src/subagent.ts#L43-L45, repo://src/subagent.ts#L603-L605
- **Layer 2 — host storage store**: the `subagent` store holds `Record<sessionId, { ts, entries }>`. Writes are event-driven only: running→terminal transitions flush immediately (a debounced write could lose the terminal state in its 200ms window), ordinary changes debounce 200ms. Each session record's `ts` is refreshed on access, implementing TTL renewal; a cleanup at tracker creation deletes sessions untouched for `subagent.ttlDays` days (default 3; 0 = keep forever). repo://src/subagent.ts#L246-L260, repo://src/subagent.ts#L229-L243, repo://src/subagent.ts#L400-L412

## Presentation

`entries()` sorts running-first, then by start time descending. The panel row renders the neon icon grammar; the dialog splits running vs. history (auto-collapsing history above 6 entries), animates per-status status-words (glitch/neon effects on a shared 150ms deterministic tick), and lets the user expand a row to copy the session id or navigate directly into the child session via the host router. repo://src/subagent.ts#L590-L597, repo://src/dialogs.tsx#L228-L255, repo://src/dialogs.tsx#L270-L276

Debug tracing appends `[subagent]`-prefixed lines to `/tmp/opencode-status-bar-debug.log`, with poll-source parsing excluded to keep the log readable at 500ms cadence. repo://src/subagent.ts#L62-L68, repo://src/subagent.ts#L355
