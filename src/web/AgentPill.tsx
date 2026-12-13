// Live presence for every active agent on this board: listening, drawing, what it has seen of
// your edits, or when it will receive them (with a per-agent "Send now" shortcut).

import { useEffect, useReducer, type CSSProperties } from 'react'
import { activeAgents, statusLine, type AgentStatus } from '../core/status.ts'
import { agentCssVars, agentStyle, sendEditsNow } from './store.ts'
import type { Theme } from './theme.ts'

export function AgentPill({ agents, theme }: { agents: AgentStatus[]; theme: Theme }) {
  // "4 s ago" and "in 3 s" update every second.
  const [, tick] = useReducer((n: number) => n + 1, 0)
  useEffect(() => {
    const timer = setInterval(tick, 1000)
    return () => clearInterval(timer)
  }, [])

  const now = Date.now()
  const items = activeAgents(agents, now)
    .map((agent) => {
      const style = agentStyle(agent.name)
      const line = statusLine(agent, style.label, now)
      return line ? { agent, style, line } : undefined
    })
    .filter((x): x is NonNullable<typeof x> => !!x)

  if (!items.length) return null

  return (
    <div className="agent-dock" aria-live="polite">
      {items.map(({ agent, style, line }) => {
        const live = agent.listening || line.kind === 'drawing'
        const title = agent.listening
          ? `${style.label} is watching this board and receives your edits after a pause`
          : line.kind === 'unseen'
            ? `${style.label} sees these edits the next time it reads the board`
            : undefined
        return (
          <div
            key={agent.name}
            className={`agent-pill ${line.kind}`}
            style={agentCssVars(agent.name, theme) as CSSProperties}
            title={title}
          >
            <span className={live ? 'pip live' : 'pip'} />
            <span className="pill-text">{line.text}</span>
            {line.kind === 'due' && (
              <button onClick={() => sendEditsNow(agent.name)} title={`Send edits to ${style.label} now`}>
                Send now
              </button>
            )}
          </div>
        )
      })}
    </div>
  )
}
