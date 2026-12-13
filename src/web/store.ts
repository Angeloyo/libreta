// The browser's state: the library, the open board, and the connection to the server.
// Edits are applied locally first (same engine as the server), then sent as ops.

import { useSyncExternalStore } from 'react'
import { agentLabel, agentStyle, type AgentStyle } from '../core/agents.ts'
import { apply } from '../core/apply.ts'
import type { HistoryEntry } from '../core/history.ts'
import type { Board, Rect, Shape } from '../core/model.ts'
import type { Op } from '../core/ops.ts'
import type { AgentStatus } from '../core/status.ts'
import type { Entry } from '../server/library.ts'
import type { Theme } from './theme.ts'

export { agentLabel, agentStyle }

export interface State {
  connected: boolean
  library: Entry[]
  /** Path of the open board, e.g. "Work/Checkout flow". */
  path?: string
  board?: Board
  /** Who made the latest change: lets the canvas animate the agent's work. */
  lastBy?: 'human' | 'agent'
  /** The agent's most recent change, and its name, for the "undo" button and highlight color. */
  agentRev?: number
  agentName?: string
  /** What the agents working on this board are doing (listening, drawing, what they've seen). */
  agents?: AgentStatus[]
  errors: string[]
  /** Who did what on this board, oldest first (loaded when the history panel opens). */
  history?: { oldest: number; entries: HistoryEntry[] }
  historyOpen: boolean
  /** The board as it was at an earlier rev, shown read-only while looking through history. */
  preview?: { rev: number; board: Board }
}

let state: State = { connected: false, library: [], errors: [], historyOpen: false }
const listeners = new Set<() => void>()
let socket: WebSocket | undefined
let reconnectTimer: ReturnType<typeof setTimeout> | undefined
/** What the human is looking at and has selected; sent to the server for the agent. */
let presence: { view?: Rect; selection?: string[] } = {}

function set(patch: Partial<State>): void {
  state = { ...state, ...patch }
  for (const l of listeners) l()
}

export function useStore(): State {
  return useSyncExternalStore(
    (l) => (listeners.add(l), () => listeners.delete(l)),
    () => state,
  )
}

export const getState = () => state

function send(message: object): void {
  if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify(message))
}

type ServerMessage =
  | { type: 'library'; tree: Entry[] }
  | { type: 'sync'; path: string; name: string; rev: number; shapes: Shape[]; last?: 'human' | 'agent'; entry?: HistoryEntry }
  | { type: 'navigate'; path: string }
  | { type: 'renamed'; from: string; to: string }
  | { type: 'gone'; path: string }
  | { type: 'error'; errors: string[] }
  | { type: 'applied'; rev: number; as: 'edit' | 'undo' | 'redo' }
  | { type: 'history'; path: string; oldest: number; entries: HistoryEntry[] }
  | { type: 'preview'; path: string; rev: number; shapes: Shape[] | null }
  | { type: 'agents'; path: string; agents: AgentStatus[] }

export function connect(): void {
  if (socket && (socket.readyState === WebSocket.OPEN || socket.readyState === WebSocket.CONNECTING)) return
  clearTimeout(reconnectTimer)
  const url = `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`
  const ws = new WebSocket(url)
  socket = ws
  ws.onopen = () => {
    if (socket !== ws) return
    set({ connected: true })
    if (state.path) {
      send({ type: 'open', path: state.path })
      send({ type: 'presence', ...presence })
    }
  }
  ws.onclose = () => {
    if (socket !== ws) return
    socket = undefined
    set({ connected: false, agents: undefined })
    reconnectTimer = setTimeout(connect, 1000)
  }
  ws.onmessage = (event) => {
    const msg = JSON.parse(event.data) as ServerMessage
    if (msg.type === 'library') set({ library: msg.tree })
    else if (msg.type === 'sync') {
      if (msg.path !== state.path) return // a late message from the board we just left
      const history = state.history
      const fresh = history && msg.entry && msg.entry.rev > (history.entries.at(-1)?.rev ?? -1)
      set({
        board: { name: msg.name, rev: msg.rev, shapes: msg.shapes, log: [] },
        lastBy: msg.last,
        agentRev: msg.last === 'agent' ? msg.rev : state.agentRev,
        agentName: msg.last === 'agent' ? msg.entry?.agent : state.agentName,
        history: fresh ? { ...history, entries: [...history.entries, msg.entry!] } : history,
      })
    } else if (msg.type === 'renamed' && msg.from === state.path) {
      set({ path: msg.to })
      history.replaceState(null, '', toHash(msg.to))
    } else if (msg.type === 'navigate') location.hash = toHash(msg.path)
    else if (msg.type === 'gone' && msg.path === state.path) {
      location.hash = ''
      set({ path: undefined, board: undefined, agents: undefined, history: undefined, preview: undefined })
    } else if (msg.type === 'error') set({ errors: msg.errors })
    else if (msg.type === 'agents' && msg.path === state.path) set({ agents: msg.agents })
    else if (msg.type === 'history' && msg.path === state.path) set({ history: { oldest: msg.oldest, entries: msg.entries } })
    else if (msg.type === 'preview' && msg.path === state.path && msg.rev === wantedPreview && state.board) {
      set({ preview: msg.shapes ? { rev: msg.rev, board: { ...state.board, rev: msg.rev, shapes: msg.shapes } } : undefined })
    } else if (msg.type === 'applied') {
      if (msg.as === 'undo') redoStack.push(msg.rev)
      else undoStack.push(msg.rev)
      if (msg.as === 'edit') redoStack.length = 0
    }
  }
}

export function clearErrors(): void {
  if (state.errors.length) set({ errors: [] })
}

export function openBoard(path: string | undefined): void {
  if (path === state.path) return
  set({ path, board: undefined, errors: [], agentRev: undefined, agentName: undefined, agents: undefined, history: undefined, preview: undefined })
  wantedPreview = undefined
  presence = {}
  undoStack.length = redoStack.length = 0
  if (path) send({ type: 'open', path })
}

/** Applies a human edit locally right away, and sends it to the server. */
export function edit(ops: Op[], label?: string): void {
  if (!state.board || !ops.length) return
  if (!state.connected) {
    set({ errors: ['Offline — waiting to reconnect before saving edits.'] })
    return
  }
  const result = apply(state.board, ops, { by: 'human', label })
  if (!result.ok) {
    set({ errors: result.errors })
    return
  }
  set({ board: result.board, lastBy: 'human', errors: [] })
  send({ type: 'ops', ops, label })
}

// Revs of this browser's own changes (and of its undos), newest last.
const undoStack: number[] = []
const redoStack: number[] = []

export function undo(): void {
  const rev = undoStack.pop()
  if (rev !== undefined) send({ type: 'undo', rev, as: 'undo' })
}

export function redo(): void {
  const rev = redoStack.pop()
  if (rev !== undefined) send({ type: 'undo', rev, as: 'redo' })
}

/** Tells a watching agent (or all watching agents) about the human's edits now. */
export function sendEditsNow(agent?: string): void {
  send({ type: 'flush', agent })
}

/** Rejects the agent's latest change (sent as a human undo, so it can itself be undone). */
export function undoAgent(rev: number): void {
  send({ type: 'undo', rev, as: 'edit' })
}

/** CSS custom properties carrying a specific agent's light/dark identity colors. */
export function agentCssVars(agent: string | undefined, theme: Theme): Record<string, string> {
  const s: AgentStyle = agentStyle(agent)
  const palette = theme === 'dark' ? s.dark : s.light
  return { '--a-ink': palette.ink, '--a-bg': palette.bg, '--a-line': palette.line }
}

// ---- History ----

let wantedPreview: number | undefined

export function toggleHistory(): void {
  const open = !state.historyOpen
  set({ historyOpen: open })
  if (open) send({ type: 'history' })
  else showRev(undefined)
}

/** Shows the board as it was at `rev` (read-only), or the live board again with undefined. */
export function showRev(rev: number | undefined): void {
  wantedPreview = rev === state.board?.rev ? undefined : rev
  if (wantedPreview === undefined) set({ preview: undefined })
  else send({ type: 'preview', rev: wantedPreview })
}

/** Makes the board look like it did at `rev`, as a new change (so it can be undone). */
export function restoreRev(rev: number): void {
  send({ type: 'restore', rev })
  showRev(undefined)
}

let presenceTimer: ReturnType<typeof setTimeout> | undefined

/** Tells the server what the human is looking at and has selected (throttled). */
export function reportPresence(patch: { view?: Rect; selection?: string[] }): void {
  presence = { ...presence, ...patch }
  if (presenceTimer) return
  presenceTimer = setTimeout(() => {
    presenceTimer = undefined
    send({ type: 'presence', ...presence })
  }, 250)
}

export const toHash = (path: string) => '#/' + path.split('/').map(encodeURIComponent).join('/')
export const fromHash = (hash: string) => decodeURIComponent(hash.replace(/^#\/?/, '')) || undefined

export async function uploadImage(file: Blob): Promise<string | undefined> {
  const res = await fetch('/api/assets', { method: 'POST', body: file })
  const text = await res.text()
  if (res.ok) return text
  set({ errors: [text] })
}

export async function libraryAction(action: string, body: { path?: string; to?: string }): Promise<string> {
  const res = await fetch('/api/library', { method: 'POST', body: JSON.stringify({ action, ...body }) })
  const text = await res.text()
  if (!res.ok) throw new Error(text)
  return text
}
