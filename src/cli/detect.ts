// Resolves which agent is invoking the CLI:
//   1. --agent <name>
//   2. $LIBRETA_AGENT
//   3. Known agent environment variables (Antigravity, Codex, Claude Code, Gemini, Cursor, ...)
//   4. Lightweight ancestor-process check (Unix fallback when a harness sets no env var)
//   5. "agent"

import { execFileSync } from 'node:child_process'
import { detectAgentFromEnv, detectAgentFromProcessName, normalizeAgent } from '../core/agents.ts'

export interface DetectedAgent {
  agent: string
  via: string
}

export function detectAgent(explicit?: string, env: Record<string, string | undefined> = process.env): DetectedAgent {
  if (explicit?.trim()) return { agent: normalizeAgent(explicit), via: '--agent' }
  const fromEnv = detectAgentFromEnv(env)
  if (fromEnv) return fromEnv
  const fromProc = detectFromAncestors()
  if (fromProc) return fromProc
  return { agent: 'agent', via: 'default' }
}

function detectFromAncestors(): DetectedAgent | undefined {
  if (process.platform === 'win32') return undefined
  try {
    let pid = process.ppid
    for (let depth = 0; depth < 8 && pid > 1; depth++) {
      const out = execFileSync('ps', ['-o', 'ppid=,comm=', '-p', String(pid)], {
        encoding: 'utf8',
        timeout: 200,
        stdio: ['ignore', 'pipe', 'ignore'],
      }).trim()
      if (!out) break
      const m = out.match(/^(\d+)\s+(.+)$/)
      if (!m) break
      const next = Number(m[1])
      const comm = m[2].trim()
      const hit = detectAgentFromProcessName(comm)
      if (hit) return { agent: hit, via: `parent process (${comm.split('/').pop()})` }
      if (next === pid) break
      pid = next
    }
  } catch {
    // Sandboxed or restricted ps: fall back quietly.
  }
  return undefined
}
