---
type: build-and-distribution
title: Build and Distribution
description: How opencode-status-bar is compiled (tsc server output plus esbuild TUI bundle), packaged for npm, installed into opencode config files, and kept version-synced.
tags: [build, esbuild, tsc, npm, installation, versioning]
verified:
  - by: openwiki/0.6.0
    at: 2026-09-28T11:14:57.805Z
sources:
  - id: openwiki-source-8037e2358a2c4f9b2c722a11
    resource: repo://AGENTS.md
  - id: openwiki-source-73df0ed958079919a89dca4d
    resource: repo://build.tui.mjs
  - id: openwiki-source-a161dd9199974f65a404baf2
    resource: repo://install.mjs
  - id: openwiki-source-5b54a58d1b51cd490b0e7162
    resource: repo://package.json
  - id: openwiki-source-23775c3de52f3ab95a13cb8b
    resource: repo://README.md
  - id: openwiki-source-4a7f3aa41c82aa0ebde166f3
    resource: repo://src/index.tsx
  - id: openwiki-source-d9b845a7425932c3767a237e
    resource: repo://src/server.ts
  - id: openwiki-source-98d5ddb014a0fd4d678f6f2a
    resource: repo://tsconfig.json
  - id: openwiki-source-7339c9c3eea55e429d14f6e6
    resource: repo://tui.js
generated: { by: "opencode", at: "2026-09-28T11:14:57.805Z" }
---

opencode-status-bar ships two runtime artifacts from one TypeScript codebase, because opencode loads plugins in two distinct hosts: a server-side plugin host and a TUI-side plugin host. The build system, package layout, installer, and version workflow all exist to serve that split.

## Dual build pipeline

`npm run build` chains both compilers: `tsc && node build.tui.mjs`. A plain `tsc` also runs as `prepublishOnly` before npm publish.

repo://package.json#L27-L33

The two compilers produce different artifacts by design:

- **tsc** compiles the whole `src/` tree into `dist/` with declaration files, under strict mode with ESNext module targets and bundler-style module resolution. This yields `dist/server.js` (the server-side entry) plus `.d.ts` files that back the package's `types` fields. repo://tsconfig.json#L1-L18
- **esbuild** (via `build.tui.mjs`) bundles only `src/index.tsx` into a single `dist/tui.js` in ESM format for the node platform. JSX is compiled by `esbuild-plugin-solid` targeting `@opentui/solid` with universal generation. Host-owned modules — `@opencode/*`, `@opentui/*`, `solid-js`, and `node:*` — are marked external so the bundle links against the versions the opencode TUI host provides at runtime, rather than shipping its own copies. repo://build.tui.mjs#L12-L20

Because JSX/Solid compilation differs between the two paths, the TUI runtime code people actually execute is the esbuild bundle, while tsc serves as the type checker and the source of server-side output and type declarations.

`build.tui.mjs` also bootstraps the generated version file: if `src/_version.ts` does not exist, it writes one from `package.json` before bundling, so a fresh clone can build without a prior `npm run version`. repo://build.tui.mjs#L6-L10

## Package layout and exports

The npm package exposes two entries matching the two hosts:

| Export | Points at | Role |
|--------|-----------|------|
| `.` | `dist/server.js` | Server-side plugin — an empty `Plugin.define` stub whose only job is to make the package visible to opencode's server-side plugin registry |
| `./tui` | `dist/tui.js` | TUI-side plugin — the sidebar panel implementation |

repo://package.json#L7-L16, repo://src/server.ts#L1-L6

Published `files` include `dist`, `src`, `tui.js`, `install.mjs`, and `README.md`. The root-level `tui.js` is a one-line re-export shim (`export { default } from "./dist/tui.js"`) that lets consumers resolve the TUI plugin from the package root without reaching into `dist`. repo://tui.js#L1, repo://package.json#L17-L23

## Installation path

The package registers a `bin` command `opencode-status-bar` that runs `install.mjs`. The installer operates on opencode's config directory (respecting `XDG_CONFIG_HOME`, or `%APPDATA%` on Windows):

1. It merges the plugin spec into the `plugin` array of `tui.jsonc` — the file opencode 2.x's TUI host reads plugin lists from — creating the file with a `$schema` field when it does not exist. Deduplication is by spec string, and entries may be either strings or `[spec, options]` tuples.
2. If `opencode.jsonc` already exists, it also appends the spec to its `plugins` array (server-side registration); it never creates that file.

repo://install.mjs#L60-L103, repo://package.json#L24-L26

JSONC is handled by stripping `//` line comments with a regular expression before `JSON.parse`, and the installer writes config back with two-space `JSON.stringify` formatting — meaning it rewrites the whole file rather than doing a textual splice. repo://install.mjs#L30-L48

## The plugin cache pitfall

opencode copies installed plugins into a cache at `~/.cache/opencode/packages/<name>@<range>/` and keeps loading the cached copy afterwards. Consequences:

- `npm install -g` updates do **not** reach the TUI plugin; the stale cache wins.
- Updating requires removing the cached directory (e.g. `mv ~/.cache/opencode/packages/opencode-status-bar@latest ~/.Trash/`) and restarting opencode, which re-fetches the newest version from the registry.

repo://README.md#L47-L56, repo://AGENTS.md#L39-L45

This is why the repository's own collaboration rules treat "restart opencode" as part of every TUI-affecting change's verification loop.

## Version sync flow

The version number lives in two places that must never drift: `package.json` (`version`) and `src/_version.ts` (`PLUGIN_VERSION`, a file with an auto-generated marker). Repository rules make this mechanical:

- Every code change must bump the npm version — patch for fixes, minor for features, major for breaking config/export changes; pure docs or build-script tweaks are exempt.
- Version changes go through `npm run version`, a script that reads `package.json` and regenerates `src/_version.ts`; hand-editing the generated file is forbidden.
- Both files must land in the same commit as the code change.

repo://AGENTS.md#L7-L37, repo://package.json#L31

At runtime the TUI module imports `PLUGIN_VERSION` from the generated file, so the bundled plugin carries its own version constant. repo://src/index.tsx#L11

## Verification commands

The mandatory pre-commit gate is:

```bash
npm run typecheck && npm run build
```

`typecheck` is `tsc --noEmit` (repo://package.json#L30). Because the esbuild bundle externals differ from tsc's view of the world, both steps are needed: tsc proves types, esbuild proves the Solid JSX pipeline still bundles.
