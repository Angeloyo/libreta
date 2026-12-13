// What an agent is doing on a board, as the browser shows it: one short line in a corner pill.
// The server tracks the state from the agent's calls; the browser turns it into words every second.

/** One agent's state on one board, as the server sends it to the browser. */
export interface AgentStatus {
  name: string
  /** A `libreta watch` (or `libreta wait`) is connected: the agent hears about edits as they happen. */
  listening: boolean
  /** When a watch will next tell the agent about the human's edits (once they pause). */
  due?: number
  /** An apply is in flight. */
  drawing: boolean
  /** How many of the human's edits the agent hasn't seen yet. */
  unseen: number
  /** The latest thing it did: caught up on the human's edits, drew, or looked at the board. */
  last?: { what: 'saw' | 'drew' | 'looked'; at: number; edits?: number }
}

export type StatusKind = 'drawing' | 'due' | 'unseen' | 'saw' | 'listening' | 'idle'

/** "Drawing…" stays up this long after a change lands, so a quick apply still shows. */
export const DRAWING_MS = 3000
/** While listening, "saw your edit" shows this long, then it goes back to "listening". */
export const SAW_MS = 60_000
/** An agent that did nothing for this long, and isn't listening, drops out of the pill. */
export const GONE_MS = 60 * 60_000

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`
const yourEdits = (n = 1) => (n === 1 ? 'your edit' : `your ${n} edits`)

function ago(ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000))
  if (s < 1) return 'just now'
  if (s < 60) return `${s} s ago`
  if (s < 3600) return `${Math.floor(s / 60)} min ago`
  return `${Math.floor(s / 3600)} h ago`
}

/** The pill's line for an agent shown as `who` (e.g. "Antigravity"), or undefined to show nothing. */
export function statusLine(a: AgentStatus, who: string, now: number): { kind: StatusKind; text: string } | undefined {
  const last = a.last
  if (a.drawing || (last?.what === 'drew' && now - last.at < DRAWING_MS)) return { kind: 'drawing', text: `${who} is drawing…` }
  if (!a.listening && (!last || now - last.at > GONE_MS)) return undefined
  if (a.unseen && a.listening && a.due !== undefined) {
    const s = Math.max(1, Math.ceil((a.due - now) / 1000))
    return { kind: 'due', text: `${who} sees ${yourEdits(a.unseen)} in ${s} s` }
  }
  if (a.unseen) return { kind: 'unseen', text: `${plural(a.unseen, 'edit')} ${who} hasn't seen yet` }
  if (last?.what === 'saw' && (!a.listening || now - last.at < SAW_MS)) return { kind: 'saw', text: `${who} saw ${yourEdits(last.edits)} · ${ago(now - last.at)}` }
  if (a.listening) return { kind: 'listening', text: `${who} · listening` }
  return last && { kind: 'idle', text: `${who} ${last.what === 'drew' ? 'drew' : 'looked'} ${ago(now - last.at)}` }
}

const agentRank = (a: AgentStatus) => (a.drawing ? 2 : a.listening ? 1 : 0)

/** All agents that currently have something to show on the board, most active first. */
export function activeAgents(agents: AgentStatus[], now: number): AgentStatus[] {
  return [...agents]
    .filter((a) => a.drawing || a.listening || (a.last && now - a.last.at <= GONE_MS))
    .sort((a, b) => agentRank(b) - agentRank(a) || (b.last?.at ?? 0) - (a.last?.at ?? 0))
}

/** The agent the pill is about when several worked on a board: drawing, then listening, then latest. */
export function leadAgent(agents: AgentStatus[]): AgentStatus | undefined {
  return [...agents].sort((a, b) => agentRank(b) - agentRank(a) || (b.last?.at ?? 0) - (a.last?.at ?? 0))[0]
}
