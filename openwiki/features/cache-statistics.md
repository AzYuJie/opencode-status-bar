---
type: cache-statistics
title: Cache Statistics
description: How the cache hit-rate feature computes the industry-formula hit rate from session aggregates with message-traversal fallback, grades colors, deadzones trends, and estimates cost savings from model pricing.
tags: [cache, hit-rate, tokens, pricing, statistics]
verified:
  - by: openwiki/0.6.0
    at: 2026-09-28T11:14:57.805Z
sources:
  - id: openwiki-source-13ef3ba777df8b10cc559590
    resource: repo://src/cache.ts
  - id: openwiki-source-74e011392219e538e9b7ed42
    resource: repo://src/dialogs.tsx
  - id: openwiki-source-4a7f3aa41c82aa0ebde166f3
    resource: repo://src/index.tsx
  - id: openwiki-source-673db4734f44a6ee3a61eeec
    resource: repo://src/usage.ts
generated: { by: "opencode", at: "2026-09-28T11:14:57.805Z" }
---

The `⇄ 87%` item in the panel header and its detail dialog visualize how much of the session's prompt traffic is served from the provider's prompt cache. The feature is a port of opencode-visual-cache with an enhanced dialog, and its correctness rests on one formula choice plus one data-source priority.

## Hit-rate formula

The hit rate uses the industry "total hit rate" formula — cache reads over all cache-eligible input traffic, *including cache writes in the denominator*:

```
hitRate = cacheRead / (input + cacheRead + cacheWrite) × 100
```

Including writes is deliberate: cache-write tokens are real billed input traffic, so excluding them would overstate the hit rate. A message whose denominator is zero yields no hit-rate sample at all. repo://src/cache.ts#L1-L7, repo://src/cache.ts#L42-L47

The same formula is reused by the usage-statistics dialog, keeping the two cache numbers consistent across the UI. repo://src/usage.ts#L263-L271

## Data source priority

`collectCacheStats(ctx, sessionID)` reads from the host's in-memory data cache with a two-tier strategy:

1. **Session aggregate first** — `session.tokens` (database-level aggregation, immune to sync-layer truncation) supplies input/read/write/output totals.
2. **Message traversal fallback** — if the aggregate is all zeros, the layer walks assistant messages and sums their token fields; the same walk always collects per-message metrics regardless of tier.

repo://src/cache.ts#L49-L89

If nothing usable is found, or any host access throws, the function returns an `EMPTY` stats object with `hasData: false` — the panel shows `--` and the feature never crashes the host. An absent `sessionID` (non-session views) also yields `EMPTY`. repo://src/cache.ts#L36, repo://src/cache.ts#L49-L50, repo://src/cache.ts#L134-L136

## Dialog-only metrics

The message walk additionally produces per-message signals that only the dialog surfaces:

- `lastHitRate` — hit rate of the last valid assistant message;
- `trend` — last minus previous hit rate, with a deadzone: differences under 0.5 percentage points count as "no trend" and stay `undefined`;
- `stepCount` — number of assistant messages (approximate step count);
- `lastCost` — the last message's cost.

repo://src/cache.ts#L60-L97

## Cost saving estimation

When the session's provider and model are known, the layer looks up pricing from `ctx.data.location.model.list()` (preferring the non-tiered cost entry) and estimates savings as:

```
saved = cacheRead × (inputPrice − cacheReadPrice) / 1_000_000
```

Savings are zero when pricing is unavailable or the cache-read price is not actually cheaper. The session's aggregate cost and the model's per-Mtok prices (input/read/write) are exposed to the dialog's model section. repo://src/cache.ts#L98-L133

## Color grading and formatting

- Dialog hit-rate color: ≥85 success green, ≥70 warning yellow, below red — the same grading the usage dialog applies to its cache-hit metric.
- `fmtCost` uses precision grading to keep small amounts visible: ≥$1 → 2 decimals, ≥$0.01 → 3, smaller → 4 (so $0.0004 doesn't render as $0.00).
- `fmtTokens` abbreviates to k/M; the usage layer extends it with a G tier.

repo://src/dialogs.tsx#L97-L98, repo://src/cache.ts#L139-L151, repo://src/usage.ts#L326-L329

## Recompute triggers

The panel recomputes cache stats when the host emits `session.step.ended`, `session.usage.updated`, or `session.idle` — bumping a tick signal whose memo re-invokes `collectCacheStats`. There is no timer behind this number. repo://src/index.tsx#L620-L624
