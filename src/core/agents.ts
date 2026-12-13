// Known coding agents: how they are identified from the shell environment, how they are named,
// and the subtle identity color each one carries in the browser UI.

export interface AgentStyle {
  id: string
  label: string
  short: string
  /** Light-mode accent ink, pale badge background, and subtle border. */
  light: { ink: string; bg: string; line: string }
  /** Dark-mode accent ink, dark tinted badge background, and subtle border. */
  dark: { ink: string; bg: string; line: string }
}

interface AgentRule extends AgentStyle {
  /** Environment variables whose presence identifies this agent's shell. */
  env: string[]
  /** Process names (lowercased substrings) matched only as a fallback when no env var is set. */
  procs: string[]
}

const KNOWN: AgentRule[] = [
  {
    id: 'antigravity',
    label: 'Antigravity',
    short: 'Ag',
    env: ['ANTIGRAVITY_AGENT', 'ANTIGRAVITY_CONVERSATION_ID', 'ANTIGRAVITY_TRAJECTORY_ID', 'ANTIGRAVITY_CLI_ALIAS'],
    procs: ['antigravity', 'agy'],
    light: { ink: '#1d4ed8', bg: '#eff6ff', line: '#bfdbfe' },
    dark: { ink: '#60a5fa', bg: '#162447', line: '#29488c' },
  },
  {
    id: 'codex',
    label: 'Codex',
    short: 'Cx',
    env: ['CODEX_THREAD_ID', 'CODEX_SANDBOX', 'CODEX_CI', 'CODEX_MANAGED_BY_NPM', 'CODEX_SHELL'],
    procs: ['codex'],
    light: { ink: '#15803d', bg: '#f0fdf4', line: '#bbf7d0' },
    dark: { ink: '#4ade80', bg: '#0f2d1a', line: '#1f5e36' },
  },
  {
    id: 'claude',
    label: 'Claude',
    short: 'Cl',
    env: ['CLAUDECODE', 'CLAUDE_CODE', 'CLAUDE_CODE_ENTRYPOINT'],
    procs: ['claude'],
    light: { ink: '#b45309', bg: '#fffbeb', line: '#fde68a' },
    dark: { ink: '#fbbf24', bg: '#2f200a', line: '#6b4712' },
  },
  {
    id: 'gemini',
    label: 'Gemini',
    short: 'Ge',
    env: ['GEMINI_CLI', 'GEMINI_CLI_SYSTEM_DEFAULTS_PATH'],
    procs: ['gemini'],
    light: { ink: '#0f766e', bg: '#f0fdfa', line: '#99f6e4' },
    dark: { ink: '#2dd4bf', bg: '#0c2d2b', line: '#1b5f5a' },
  },
  {
    id: 'cursor',
    label: 'Cursor',
    short: 'Cu',
    env: ['CURSOR_AGENT', 'CURSOR_TRACE_ID'],
    procs: ['cursor-agent'],
    light: { ink: '#334155', bg: '#f1f5f9', line: '#cbd5e1' },
    dark: { ink: '#cbd5e1', bg: '#212936', line: '#445269' },
  },
  {
    id: 'opencode',
    label: 'OpenCode',
    short: 'Oc',
    env: ['OPENCODE', 'OPENCODE_CLIENT'],
    procs: ['opencode'],
    light: { ink: '#be123c', bg: '#fff1f2', line: '#fecdd3' },
    dark: { ink: '#fb7185', bg: '#31121b', line: '#6d253a' },
  },
  {
    id: 'windsurf',
    label: 'Windsurf',
    short: 'Ws',
    env: ['WINDSURF_AGENT', 'CODEIUM_AGENT'],
    procs: ['windsurf'],
    light: { ink: '#0369a1', bg: '#f0f9ff', line: '#bae6fd' },
    dark: { ink: '#38bdf8', bg: '#0f2738', line: '#1d5275' },
  },
  {
    id: 'amp',
    label: 'Amp',
    short: 'Am',
    env: ['AMP_CURRENT_THREAD_ID', 'AMP_TOOLBOX'],
    procs: ['amp'],
    light: { ink: '#a16207', bg: '#fefce8', line: '#fef08a' },
    dark: { ink: '#facc15', bg: '#2e2409', line: '#614d12' },
  },
  {
    id: 'aider',
    label: 'Aider',
    short: 'Ai',
    env: ['AIDER_MODEL'],
    procs: ['aider'],
    light: { ink: '#0e7490', bg: '#ecfeff', line: '#a5f3fc' },
    dark: { ink: '#22d3ee', bg: '#0c2a33', line: '#195769' },
  },
  {
    id: 'cline',
    label: 'Cline',
    short: 'Cn',
    env: ['CLINE_ACTIVE'],
    procs: ['cline'],
    light: { ink: '#4d7c0f', bg: '#f7fee7', line: '#d9f99d' },
    dark: { ink: '#a3e635', bg: '#1e2c0c', line: '#416117' },
  },
  {
    id: 'roo',
    label: 'Roo',
    short: 'Ro',
    env: ['ROO_CODE'],
    procs: [],
    light: { ink: '#c2410c', bg: '#fff7ed', line: '#fed7aa' },
    dark: { ink: '#fb923c', bg: '#311a0b', line: '#6c3816' },
  },
  {
    id: 'copilot',
    label: 'Copilot',
    short: 'Cp',
    env: ['COPILOT_CLI', 'GITHUB_COPILOT_CLI'],
    procs: ['copilot'],
    light: { ink: '#1e40af', bg: '#eff6ff', line: '#bfdbfe' },
    dark: { ink: '#93c5fd', bg: '#17254d', line: '#2d4b99' },
  },
  {
    id: 'goose',
    label: 'Goose',
    short: 'Go',
    env: ['GOOSE_AGENT'],
    procs: ['goose'],
    light: { ink: '#9f1239', bg: '#fff1f2', line: '#fecdd3' },
    dark: { ink: '#fda4af', bg: '#2f131c', line: '#67293c' },
  },
  {
    id: 'kiro',
    label: 'Kiro',
    short: 'Ki',
    env: ['KIRO_AGENT'],
    procs: ['kiro'],
    light: { ink: '#047857', bg: '#ecfdf5', line: '#a7f3d0' },
    dark: { ink: '#34d399', bg: '#0c2b21', line: '#195a45' },
  },
]

const BY_ID = new Map(KNOWN.map((a) => [a.id, a]))

const GENERIC: AgentStyle = {
  id: 'agent',
  label: 'Agent',
  short: 'Ag',
  light: { ink: '#3f3f46', bg: '#f4f4f5', line: '#d4d4d8' },
  dark: { ink: '#d4d4d8', bg: '#27272a', line: '#44444a' },
}

const FALLBACK_PALETTES: Pick<AgentStyle, 'light' | 'dark'>[] = [
  { light: { ink: '#1d4ed8', bg: '#eff6ff', line: '#bfdbfe' }, dark: { ink: '#60a5fa', bg: '#162447', line: '#29488c' } },
  { light: { ink: '#15803d', bg: '#f0fdf4', line: '#bbf7d0' }, dark: { ink: '#4ade80', bg: '#0f2d1a', line: '#1f5e36' } },
  { light: { ink: '#b45309', bg: '#fffbeb', line: '#fde68a' }, dark: { ink: '#fbbf24', bg: '#2f200a', line: '#6b4712' } },
  { light: { ink: '#0f766e', bg: '#f0fdfa', line: '#99f6e4' }, dark: { ink: '#2dd4bf', bg: '#0c2d2b', line: '#1b5f5a' } },
  { light: { ink: '#be123c', bg: '#fff1f2', line: '#fecdd3' }, dark: { ink: '#fb7185', bg: '#31121b', line: '#6d253a' } },
  { light: { ink: '#0369a1', bg: '#f0f9ff', line: '#bae6fd' }, dark: { ink: '#38bdf8', bg: '#0f2738', line: '#1d5275' } },
]

/** Normalizes a raw agent name to a clean id suitable for storage and URLs. */
export function normalizeAgent(raw: string | undefined): string {
  const clean = (raw ?? '').trim().toLowerCase().replace(/[^a-z0-9._-]+/g, '-').replace(/^-+|-+$/g, '')
  return clean || 'agent'
}

/** Detects which agent owns an environment, returning the agent id and the matched env variable. */
export function detectAgentFromEnv(env: Record<string, string | undefined>): { agent: string; via: string } | undefined {
  if (env.LIBRETA_AGENT?.trim()) return { agent: normalizeAgent(env.LIBRETA_AGENT), via: '$LIBRETA_AGENT' }
  for (const rule of KNOWN) {
    const hit = rule.env.find((k) => {
      const v = env[k]
      return v !== undefined && v !== '' && v !== '0' && v !== 'false'
    })
    if (hit) return { agent: rule.id, via: `$${hit}` }
  }
  return undefined
}

/** Matches an ancestor process command name against known coding agents. */
export function detectAgentFromProcessName(command: string): string | undefined {
  const base = command.trim().toLowerCase().split('/').pop() ?? ''
  if (!base) return undefined
  for (const rule of KNOWN) {
    if (rule.procs.some((p) => base === p || base.startsWith(p + '-') || base.startsWith(p + '.'))) return rule.id
  }
  return undefined
}

/** Display metadata (label, 2-char monogram, light/dark colors) for any agent name. */
export function agentStyle(raw?: string): AgentStyle {
  if (!raw) return GENERIC
  const id = normalizeAgent(raw)
  const known = BY_ID.get(id)
  if (known) return known
  if (id === 'agent') return GENERIC
  const words = raw.trim().split(/[\s_-]+/).filter(Boolean)
  const label = words.map((w) => w[0].toUpperCase() + w.slice(1)).join(' ') || 'Agent'
  const short = words.length >= 2 ? (words[0][0] + words[1][0]).toUpperCase() : label.slice(0, 2)
  let hash = 0
  for (const ch of id) hash = (Math.imul(hash, 31) + ch.charCodeAt(0)) >>> 0
  const palette = FALLBACK_PALETTES[hash % FALLBACK_PALETTES.length]
  return { id, label, short, ...palette }
}

/** Human-readable name for an agent id ("antigravity" → "Antigravity", "opencode" → "OpenCode"). */
export function agentLabel(agent?: string): string {
  return agentStyle(agent).label
}
