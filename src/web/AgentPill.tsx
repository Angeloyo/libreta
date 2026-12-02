// What the agent is doing on this board, in one quiet line in a corner: listening, drawing, what it
// has seen of your edits, or when it will see them (with a way to send them right away).

import { useEffect, useReducer } from 'react'
import { leadAgent, statusLine, type AgentStatus } from '../core/status.ts'
import { agentLabel, sendEditsNow } from './store.ts'

export function AgentPill({ agents }: { agents: AgentStatus[] }) {
  // "4 s ago" and "in 3 s" move on by themselves: redraw every second.
  const [, tick] = useReducer((n: number) => n + 1, 0)
  useEffect(() => {
    const timer = setInterval(tick, 1000)
    return () => clearInterval(timer)
  }, [])

  const agent = leadAgent(agents)
  const who = agentLabel(agent?.name)
  const line = agent && statusLine(agent, who, Date.now())
  if (!agent || !line) return null
  const live = agent.listening || line.kind === 'drawing'
  const title = agent.listening
    ? `${who} is watching this board: it hears about your edits once you pause`
    : line.kind === 'unseen'
      ? `${who} sees them the next time it looks at the board`
      : undefined
  return (
    <div className={`agent-pill ${line.kind}`} title={title}>
      <span className={live ? 'pip live' : 'pip'} />
      <span>{line.text}</span>
      {line.kind === 'due' && (
        <button onClick={sendEditsNow} title={`Tell ${who} now instead of waiting for you to pause`}>
          Send now
        </button>
      )}
    </div>
  )
}
