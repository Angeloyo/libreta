// Open boards live in memory as "rooms": the board, the browsers showing it, what the human
// is looking at, what each agent has already seen and is doing. The server is the source of truth.

import type { WebSocket } from 'ws'
import { apply, type ApplyContext, type ApplyResult } from '../core/apply.ts'
import type { Author, Board, Changeset } from '../core/model.ts'
import { debounce, type Debounce } from '../core/debounce.ts'
import { historyEntry, restore, revert, type HistoryResult } from '../core/history.ts'
import { GONE_MS, type AgentStatus } from '../core/status.ts'
import { UserError } from './errors.ts'
import type { Op } from '../core/ops.ts'
import { humanChangesSince, otherAgentChangesSince, type Presence } from '../core/view.ts'
import { loadBoard, saveBoard } from './library.ts'
import { broadcastLibrary } from './sockets.ts'

/** A `libreta wait` or `libreta watch`: told about edits once they pause. */
export interface Listener {
  agent: string
  /** Whether edits by other agents also wake this listener (default: human edits only). */
  includeAgents: boolean
  /** Poked by matching changesets; reports when it fires. */
  quiet: Debounce
  /** The board was deleted. */
  gone(): void
}

/** What an agent did on a board while the server ran, for the browser's pill. */
interface Activity {
  /** Apply and undo calls in flight. */
  drawing: number
  last?: AgentStatus['last']
}

export interface Room {
  path: string
  board: Board
  clients: Set<WebSocket>
  presence?: Presence
  /** Per agent name: the selection it last heard about. (The rev it last saw lives in the board.) */
  seenSelection: Map<string, string[]>
  /** `libreta wait` and `libreta watch` calls, woken by every human changeset. */
  listeners: Set<Listener>
  /** Per agent name: what it's doing on this board. */
  agents: Map<string, Activity>
  saveTimer?: ReturnType<typeof setTimeout>
}

const rooms = new Map<string, Room>()
/** The board the human most recently had in front of them. */
let active: string | undefined

export function getRoom(path: string): Room {
  let room = rooms.get(path)
  if (!room) {
    const board = loadBoard(path)
    const agents = new Map<string, Activity>()
    // Restore recent agent activity from the board log so browser reloads and server restarts
    // still show who was just working on this board.
    const cutoff = Date.now() - GONE_MS
    for (const cs of board.log) {
      if (cs.by !== 'agent' || cs.at < cutoff) continue
      const name = cs.agent ?? 'agent'
      agents.set(name, { drawing: 0, last: { what: 'drew', at: cs.at } })
    }
    room = { path, board, clients: new Set(), seenSelection: new Map(), listeners: new Set(), agents }
    rooms.set(path, room)
  }
  return room
}

export function activeBoard(): string | undefined {
  return active
}

export function setActive(path: string): void {
  active = path
}

/** Applies ops, then saves, broadcasts and wakes listeners. */
export function applyToRoom(room: Room, ops: Op[], ctx: ApplyContext): ApplyResult {
  const result = apply(room.board, ops, ctx)
  if (!result.ok || !result.changeset) return result
  room.board = result.board
  committed(room, result.changeset)
  return result
}

/** Undoes changeset `rev` (by anyone) as a new changeset by `by`. */
export function revertInRoom(room: Room, rev: number, by: Author, agent?: string): HistoryResult {
  const target = room.board.log.find((cs) => cs.rev === rev)
  if (!target) throw new UserError(`no change with rev ${rev} in the recent history`)
  return commitResult(room, revert(room.board, target, by, agent))
}

/** Makes the board look as it did at `rev`, as a new changeset. */
export function restoreInRoom(room: Room, rev: number, by: Author, agent?: string): HistoryResult {
  return commitResult(room, restore(room.board, rev, by, agent))
}

function commitResult(room: Room, result: HistoryResult): HistoryResult {
  if (!result.changeset) return result
  room.board = result.board
  committed(room, result.changeset)
  return result
}

function committed(room: Room, cs: Changeset): void {
  broadcast(room, syncMessage(room))
  scheduleSave(room)
  let poked = false
  for (const listener of room.listeners) {
    if (cs.by === 'human' || (listener.includeAgents && cs.by === 'agent' && cs.agent && cs.agent !== listener.agent)) {
      listener.quiet.poke()
      poked = true
    }
  }
  if (cs.by === 'human' || poked) broadcastAgents(room)
}

/** The last rev `agent` saw on this board (undefined: it never looked). */
export function seenBy(room: Room, agent: string): number | undefined {
  return room.board.seen?.[agent]
}

const unseenEdits = (room: Room, seen: number | undefined) => (seen === undefined ? 0 : humanChangesSince(room.board, seen, Infinity).length)

export function markSeen(room: Room, agent: string, rev = room.board.rev): void {
  const before = seenBy(room, agent)
  if (before === rev) return
  const edits = unseenEdits(room, before)
  room.board.seen = { ...room.board.seen, [agent]: rev }
  scheduleSave(room)
  if (!edits) return
  activity(room, agent).last = { what: 'saw', at: Date.now(), edits }
  broadcastAgents(room)
}

function activity(room: Room, agent: string): Activity {
  let a = room.agents.get(agent)
  if (!a) room.agents.set(agent, (a = { drawing: 0 }))
  return a
}

/**
 * An agent's call on this board starts: 'look' (read, changes, look) or 'draw' (apply, undo).
 * Returns the function that ends it, so the browser can say what the agent is doing.
 */
export function agentCall(room: Room, agent: string, kind: 'look' | 'draw'): (ok: boolean) => void {
  const a = activity(room, agent)
  const started = Date.now()
  if (kind === 'draw') a.drawing++
  broadcastAgents(room)
  return (ok) => {
    if (kind === 'draw') a.drawing--
    if (kind === 'draw' && ok) a.last = { what: 'drew', at: Date.now() }
    // A look that caught up on the human's edits already said so (markSeen); keep that.
    else if (!a.last || a.last.at < started) a.last = { what: 'looked', at: Date.now() }
    broadcastAgents(room)
  }
}

/**
 * Calls `report` each time the human pauses for `ms` after editing (each edit restarts the wait),
 * starting with edits the agent hasn't seen yet. While it runs, the agent counts as listening.
 * Returns the function that stops it.
 */
export function listen(
  room: Room,
  agent: string,
  ms: number,
  report: () => void,
  gone: () => void,
  includeAgents = false,
): () => void {
  const listener: Listener = { agent, includeAgents, quiet: debounce(ms, report), gone }
  room.listeners.add(listener)
  activity(room, agent)
  const seen = seenBy(room, agent)
  const hasOtherAgentEdits = includeAgents && seen !== undefined && otherAgentChangesSince(room.board, seen, agent).length > 0
  if (unseenEdits(room, seen) || hasOtherAgentEdits) listener.quiet.poke()
  broadcastAgents(room)
  return () => {
    listener.quiet.cancel()
    if (room.listeners.delete(listener)) broadcastAgents(room)
  }
}

/** The human asked to send their edits now: matching listeners report without waiting for the pause. */
export function flushListeners(room: Room, agent?: string): void {
  for (const listener of room.listeners) {
    if (!agent || listener.agent === agent) listener.quiet.flush()
  }
}

export function agentsMessage(room: Room): { type: 'agents'; path: string; agents: AgentStatus[] } {
  const agents = [...room.agents].map(([name, a]): AgentStatus => {
    const mine = [...room.listeners].filter((l) => l.agent === name)
    const due = Math.min(...mine.map((l) => l.quiet.due ?? Infinity))
    return {
      name,
      listening: mine.length > 0,
      due: Number.isFinite(due) ? due : undefined,
      drawing: a.drawing > 0,
      unseen: unseenEdits(room, seenBy(room, name)),
      last: a.last,
    }
  })
  return { type: 'agents', path: room.path, agents }
}

/** Tells the browsers showing this board what its agents are doing. */
export function broadcastAgents(room: Room): void {
  if (room.clients.size) broadcast(room, agentsMessage(room))
}

export function syncMessage(room: Room) {
  const { board } = room
  const last = board.log.at(-1)
  return { type: 'sync', path: room.path, name: board.name, rev: board.rev, shapes: board.shapes, last: last?.by, entry: last && historyEntry(board, last) }
}

export function broadcast(room: Room, message: object): void {
  const data = JSON.stringify(message)
  for (const ws of room.clients) if (ws.readyState === ws.OPEN) ws.send(data)
}

function scheduleSave(room: Room): void {
  clearTimeout(room.saveTimer)
  room.saveTimer = setTimeout(() => {
    saveBoard(room.path, room.board)
    broadcastLibrary()
  }, 300)
}

export function flushAll(): void {
  for (const room of rooms.values()) {
    clearTimeout(room.saveTimer)
    saveBoard(room.path, room.board)
  }
}

/** A board was renamed or moved on disk: keep its room (clients, presence) under the new path. */
export function renameRoom(from: string, to: string): void {
  for (const [path, room] of rooms) {
    if (path !== from && !path.startsWith(from + '/')) continue
    rooms.delete(path)
    room.path = to + path.slice(from.length)
    room.board.name = room.path.split('/').pop()!
    rooms.set(room.path, room)
    broadcast(room, { type: 'renamed', from: path, to: room.path })
    broadcast(room, syncMessage(room))
    if (active === path) active = room.path
  }
}

export function closeRoom(path: string): void {
  for (const [p, room] of rooms) {
    if (p !== path && !p.startsWith(path + '/')) continue
    clearTimeout(room.saveTimer)
    for (const listener of room.listeners) listener.gone()
    broadcast(room, { type: 'gone', path: p })
    rooms.delete(p)
    if (active === p) active = undefined
  }
}

export function allRooms(): Room[] {
  return [...rooms.values()]
}
