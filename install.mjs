#!/usr/bin/env node

/**
 * opencode-status-bar 安装脚本（OpenCode V2）
 *
 * TUI 插件写入 ~/.config/opencode/tui.jsonc 的 plugin 数组
 * （opencode 2.x 的 TUI 宿主仍从此文件读取插件列表）；
 * server 端插件同步写入 opencode.jsonc 的 plugins。
 */

import { readFile, writeFile, mkdir, access } from "node:fs/promises"
import { constants } from "node:fs"
import { homedir, platform } from "node:os"
import { join } from "node:path"

const PLUGIN_SPEC = "opencode-status-bar"

function configDir() {
  if (platform() === "win32") {
    return join(process.env.APPDATA ?? join(homedir(), "AppData", "Roaming"), "opencode")
  }
  return join(process.env.XDG_CONFIG_HOME ?? join(homedir(), ".config"), "opencode")
}

async function exists(p) {
  try { await access(p, constants.F_OK); return true }
  catch { return false }
}

async function readJSONC(p) {
  const raw = await readFile(p, "utf-8")
  const stripped = raw.replace(/^\s*\/\/.*$/gm, "")
  return JSON.parse(stripped)
}

function formatJSONC(obj) {
  return JSON.stringify(obj, null, 2) + "\n"
}

/** plugin 数组（tui.json）：字符串或 [spec, options]，按 spec 判重 */
function mergePlugin(cfg, spec) {
  const plugins = Array.isArray(cfg.plugin) ? cfg.plugin : []
  if (plugins.some((p) => (typeof p === "string" ? p : p?.[0]) === spec)) {
    return false
  }
  cfg.plugin = [...plugins, spec]
  return true
}

/** plugins 数组（opencode.json）：字符串或 { package }，按 spec 判重 */
function mergePlugins(cfg, spec) {
  const plugins = Array.isArray(cfg.plugins) ? cfg.plugins : []
  if (plugins.some((p) => (typeof p === "string" ? p : p?.package) === spec)) {
    return false
  }
  cfg.plugins = [...plugins, spec]
  return true
}

async function main() {
  const dir = configDir()
  await mkdir(dir, { recursive: true })

  // ---- tui.jsonc / tui.json（TUI 插件）----
  const tuiPathJsonc = join(dir, "tui.jsonc")
  const tuiPathJson = join(dir, "tui.json")
  let tuiChanged = false

  if (await exists(tuiPathJsonc) || await exists(tuiPathJson)) {
    const tuiPath = (await exists(tuiPathJsonc)) ? tuiPathJsonc : tuiPathJson
    const cfg = await readJSONC(tuiPath)
    tuiChanged = mergePlugin(cfg, PLUGIN_SPEC)
    if (tuiChanged) {
      await writeFile(tuiPath, formatJSONC(cfg))
      console.log(`[opencode-status-bar] Added to ${tuiPath}`)
    } else {
      console.log(`[opencode-status-bar] Already in ${tuiPath}`)
    }
  } else {
    const cfg = { $schema: "https://opencode.ai/tui.json", plugin: [PLUGIN_SPEC] }
    await writeFile(tuiPathJsonc, formatJSONC(cfg))
    console.log(`[opencode-status-bar] Created ${tuiPathJsonc}`)
    tuiChanged = true
  }

  // ---- opencode.jsonc（server 端插件注册，文件已存在时才追加）----
  const ocPath = join(dir, "opencode.jsonc")
  const ocPathJson = join(dir, "opencode.json")
  const ocExisting = (await exists(ocPath)) ? ocPath : (await exists(ocPathJson)) ? ocPathJson : null
  if (ocExisting) {
    const cfg = await readJSONC(ocExisting)
    if (mergePlugins(cfg, PLUGIN_SPEC)) {
      await writeFile(ocExisting, formatJSONC(cfg))
      console.log(`[opencode-status-bar] Also added to ${ocExisting}`)
    }
  }

  if (tuiChanged) {
    console.log("\nDone! Restart OpenCode to see the Status Bar sidebar panel.")
  } else {
    console.log("\nAlready installed. Restart OpenCode if you haven't yet.")
  }
}

main().catch((err) => {
  console.error("Install failed:", err.message)
  process.exit(1)
})
