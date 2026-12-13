#!/usr/bin/env node
// The `libreta` command. A thin client: it forwards to the local server (starting it if
// needed) and prints the server's text answer.

import { spawn } from 'node:child_process'
import { mkdirSync, openSync } from 'node:fs'
import { get } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { agentLabel } from '../core/agents.ts'
import { detectAgent } from './detect.ts'

const PORT = Number(process.env.LIBRETA_PORT ?? 4747)
const BASE = `http://127.0.0.1:${PORT}`
const SERVER = fileURLToPath(new URL('../server/main.ts', import.meta.url))

const HELP = `libreta — a shared whiteboard for humans and any AI agent

boards
  libreta ls                         list folders and boards
  libreta new <name> [--open]        create a board ("Work/Checkout flow" makes the folder too)
  libreta mkdir <folder>             create a folder
  libreta mv <from> <to>             rename or move a board or folder
  libreta rm <name>                  move a board or folder to the trash
  libreta open [board]               show a board in the browser

drawing (board defaults to the one open in the browser)
  libreta changes [board]            what changed since you last looked (run at the start of each turn)
  libreta read [board]               the board as text   --scope all|view|selection|frame:<id>|<id,id>  --detail outline|normal|full
  libreta apply [board] <<'EOF'      apply ops from stdin (line format or JSON)   --label "..."  --dry-run
  libreta look [board]               render a PNG and print its path              --scope ...  --no-badges
  libreta watch [board]              stream one line each time edits pause, until stopped
                                     --debounce <seconds> (default 5)  --include-agents
  libreta wait [board]               block until the next edit, once              --timeout <seconds>  --include-agents
  libreta undo [board]               undo your own last change (or --rev <n>)
  libreta history [board]            who changed what, newest first               --limit <n>
  libreta guide                      reference for primitives and collaboration
  libreta icons                      list available icon names (icon=bell)
  libreta whoami                     show the detected agent identity for this shell

  libreta serve                      run the server in the foreground
options: --agent <name> (default: $LIBRETA_AGENT, else auto-detected from environment)`

async function ensureServer(): Promise<void> {
  if (await healthy()) return
  const logDir = join(tmpdir(), 'libreta')
  mkdirSync(logDir, { recursive: true })
  const log = openSync(join(logDir, 'server.log'), 'a')
  spawn(process.execPath, [SERVER], { detached: true, stdio: ['ignore', log, log], env: process.env }).unref()
  for (let i = 0; i < 50; i++) {
    await new Promise((r) => setTimeout(r, 200))
    if (await healthy()) return
  }
  fail(`couldn't start the libreta server — see ${join(logDir, 'server.log')}`)
}

async function healthy(): Promise<boolean> {
  try {
    return (await fetch(`${BASE}/api/health`)).ok
  } catch {
    return false
  }
}

function fail(message: string): never {
  process.stderr.write(message.endsWith('\n') ? message : message + '\n')
  process.exit(1)
}

async function stdin(): Promise<string> {
  if (process.stdin.isTTY) fail(`pipe ops in, e.g.\n  libreta apply <<'EOF'\n  box api "API"\n  EOF`)
  const chunks: Buffer[] = []
  for await (const chunk of process.stdin) chunks.push(chunk as Buffer)
  return Buffer.concat(chunks).toString('utf8')
}

const queryOf = (params: Record<string, string | undefined>) =>
  new URLSearchParams(Object.entries(params).filter((e): e is [string, string] => e[1] !== undefined))

async function request(method: 'GET' | 'POST', path: string, params: Record<string, string | undefined>, body?: string): Promise<Response> {
  await ensureServer()
  return fetch(`${BASE}${path}?${queryOf(params)}`, { method, body })
}

function print(text: string): void {
  if (text) process.stdout.write(text.endsWith('\n') ? text : text + '\n')
}

async function call(method: 'GET' | 'POST', path: string, params: Record<string, string | undefined>, body?: string): Promise<void> {
  const res = await request(method, path, params, body)
  const text = await res.text()
  if (!res.ok) fail(text)
  print(text)
}

/** `wait` in rounds of up to 4 minutes (the server answers 204 when a round had no changes). */
async function waitForEdits(params: Record<string, string | undefined>, seconds: number): Promise<void> {
  const deadline = Date.now() + seconds * 1000
  while (Date.now() < deadline) {
    const round = Math.max(1, Math.min(240, Math.ceil((deadline - Date.now()) / 1000)))
    const res = await request('GET', '/api/wait', { ...params, timeout: String(round) })
    if (res.status === 204) continue
    const text = await res.text()
    if (!res.ok) fail(text)
    return print(text)
  }
  print(`no changes in ${seconds}s — run libreta wait again to keep waiting`)
}

/**
 * `libreta watch`: prints each line the server streams (one per burst of edits) as it arrives,
 * until stopped. Uses node:http rather than fetch, which gives up on a body quiet for 5 minutes.
 * Its own status messages go to stderr, so stdout carries only board change events.
 */
async function watch(params: Record<string, string | undefined>): Promise<void> {
  await ensureServer()
  let stopping = false
  const end = (message: string, code: number) => {
    if (stopping) return
    stopping = true
    if (message) process.stderr.write(`libreta watch: ${message}\n`)
    process.exitCode = code
    req.destroy()
  }
  const req = get(`${BASE}/api/watch?${queryOf(params)}`, (res) => {
    res.setEncoding('utf8')
    if (res.statusCode !== 200) {
      let text = ''
      res.on('data', (chunk: string) => (text += chunk))
      res.on('end', () => end(text.trim(), 1))
      return
    }
    const board = decodeURIComponent(String(res.headers['x-libreta-board']))
    if (process.stderr.isTTY) process.stderr.write(`libreta watch: watching "${board}" · one line after ${params.debounce ?? 5}s of quiet\n`)
    res.on('data', (chunk: string) => process.stdout.write(chunk))
    res.on('close', () => {
      const why = res.trailers['x-libreta-end']
      if (res.complete) end(why ? decodeURIComponent(why) : 'the server ended the watch', 1)
      else end(`lost the libreta server at ${BASE} (it stopped or restarted); run libreta watch again once it's back`, 1)
    })
  })
  req.on('error', (e) => end(`lost the libreta server at ${BASE} (${e.message}); run libreta watch again once it's back`, 1))
  for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP'] as const) {
    process.on(signal, () => end('', 0))
  }
}

async function main(): Promise<void> {
  const { values: opt, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      scope: { type: 'string' },
      detail: { type: 'string' },
      label: { type: 'string' },
      'dry-run': { type: 'boolean' },
      timeout: { type: 'string' },
      debounce: { type: 'string' },
      'include-agents': { type: 'boolean' },
      rev: { type: 'string' },
      limit: { type: 'string' },
      'no-badges': { type: 'boolean' },
      open: { type: 'boolean' },
      agent: { type: 'string' },
      help: { type: 'boolean', short: 'h' },
    },
  })
  const [command, a, b] = positionals
  const detected = detectAgent(opt.agent)
  const agent = detected.agent
  const board = a

  if (!command || opt.help || command === 'help') return void console.log(HELP)
  const library = (action: string, body: object) => call('POST', '/api/library', {}, JSON.stringify({ action, ...body }))

  switch (command) {
    case 'serve':
      await import(SERVER)
      return
    case 'whoami':
      return void console.log(`${agent} (${agentLabel(agent)}) · detected via ${detected.via}`)
    case 'ls':
      return call('GET', '/api/library', { format: 'text' })
    case 'new':
      return library('new', { path: a, open: opt.open })
    case 'mkdir':
      return library('mkdir', { path: a })
    case 'mv':
      return library('mv', { path: a, to: b })
    case 'rm':
      return library('rm', { path: a })
    case 'open':
      return call('POST', '/api/open', { board })
    case 'changes':
      return call('GET', '/api/changes', { board, agent })
    case 'read':
      return call('GET', '/api/read', { board, agent, scope: opt.scope, detail: opt.detail })
    case 'apply':
      return call('POST', '/api/apply', { board, agent, label: opt.label, dry: opt['dry-run'] ? '1' : undefined, cwd: process.cwd() }, await stdin())
    case 'look':
      return call('GET', '/api/look', { board, agent, scope: opt.scope, badges: opt['no-badges'] ? '0' : undefined })
    case 'watch':
      return watch({ board, agent, debounce: opt.debounce, agents: opt['include-agents'] ? '1' : undefined })
    case 'wait':
      return waitForEdits({ board, agent, agents: opt['include-agents'] ? '1' : undefined }, Number(opt.timeout ?? 600))
    case 'undo':
      return call('POST', '/api/undo', { board, agent, rev: opt.rev })
    case 'history':
      return call('GET', '/api/history', { board, limit: opt.limit })
    case 'guide':
      return call('GET', '/api/guide', {})
    case 'icons': {
      const { ICON_NAMES, isBrand } = await import('../core/icons.ts')
      const list = (names: string[]) => names.join(' ').replace(/(.{1,96})(\s|$)/g, '  $1\n').trimEnd()
      return void console.log(`icons (icon=<name>), drawn in the shape's color:\n${list(ICON_NAMES.filter((n) => !isBrand(n)))}\n\nbrands:\n${list(ICON_NAMES.filter(isBrand))}`)
    }
    default:
      fail(`unknown command "${command}"\n\n${HELP}`)
  }
}

main().catch((e) => fail(String(e?.message ?? e)))
