import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'

// Point the library at a fresh temp folder before importing server modules.
const tempHome = mkdtempSync(join(tmpdir(), 'libreta-test-'))
process.env.LIBRETA_HOME = tempHome

const { createBoard } = await import('./library.ts')
const { applyOps, changes, guide, history, read, undo } = await import('./agent.ts')
const { agentCall, agentsMessage, closeRoom, flushAll, getRoom } = await import('./rooms.ts')

const q = (obj: Record<string, string>) => new URLSearchParams(obj)

test('server: multi-agent changes, per-agent undo isolation, guide, and agent status', (t) => {
  t.after(() => {
    flushAll()
    rmSync(tempHome, { recursive: true, force: true })
  })

  const path = createBoard('Multi/Collab')
  const room = getRoom(path)

  // Antigravity reads and draws first.
  const firstRead = read(room, q({ agent: 'antigravity' }))
  assert.match(firstRead, /board "Multi\/Collab" rev=0 · empty/)

  const endAg = agentCall(room, 'antigravity', 'draw')
  const agApply = applyOps(room, q({ agent: 'antigravity', label: 'Add API' }), 'box api "API" rounded blue')
  endAg(true)
  assert.match(agApply, /ok rev=1/)

  // Codex reads and adds a cache.
  const cxRead = read(room, q({ agent: 'codex' }))
  assert.match(cxRead, /box api "API"/)

  const endCx = agentCall(room, 'codex', 'draw')
  const cxApply = applyOps(room, q({ agent: 'codex', label: 'Add Redis' }), 'box cache "Redis" right-of=api orange\napi -> cache "reads"')
  endCx(true)
  assert.match(cxApply, /ok rev=2/)

  // Antigravity runs `changes` and sees Codex's additions.
  const agChanges = changes(room, q({ agent: 'antigravity' }))
  assert.match(agChanges, /codex changed "Multi\/Collab"/)
  assert.match(agChanges, /\+ box cache "Redis"/)

  // Antigravity runs `undo` without --rev: reverts its own rev 1, NOT Codex's rev 2.
  const agUndo = undo(room, q({ agent: 'antigravity' }))
  assert.match(agUndo, /undid rev 1/)

  const hist = history(room, q({}))
  assert.match(hist, /rev 3 · antigravity · Undid rev 1/)
  assert.match(hist, /rev 2 · codex · Add Redis/)
  assert.match(hist, /rev 1 · antigravity · Add API/)

  // Both agents appear in the board's presence payload, and survive reloading the room from disk.
  const msg = agentsMessage(room)
  assert.ok(msg.agents.some((a) => a.name === 'antigravity'))
  assert.ok(msg.agents.some((a) => a.name === 'codex'))

  flushAll()
  closeRoom(path)
  const reloaded = getRoom(path)
  const hydrated = agentsMessage(reloaded)
  assert.ok(hydrated.agents.some((a) => a.name === 'antigravity'))
  assert.ok(hydrated.agents.some((a) => a.name === 'codex'))

  // Guide serves the canonical cross-agent skill cleanly without frontmatter.
  const g = guide()
  assert.match(g, /^# Libreta/)
  assert.doesNotMatch(g, /libreta diagram/)
  assert.doesNotMatch(g, /Claude Code's Monitor/)
})
