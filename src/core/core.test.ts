import assert from 'node:assert/strict'
import { mock, test } from 'node:test'
import { agentLabel, agentStyle, detectAgentFromEnv, detectAgentFromProcessName, normalizeAgent } from './agents.ts'
import { apply, type ApplyContext } from './apply.ts'
import { routeArrow } from './arrows.ts'
import { debounce } from './debounce.ts'
import { parseDsl } from './dsl.ts'
import { restore, revert, shapesAt } from './history.ts'
import { lint } from './lint.ts'
import { emptyBoard, getShape, type Board } from './model.ts'
import { activeAgents, leadAgent, statusLine, type AgentStatus } from './status.ts'
import { humanChangesSince, otherAgentChangesSince, readView } from './view.ts'

/** Applies line-format source, failing the test on any error. */
function run(board: Board, source: string, ctx: Partial<ApplyContext> = {}): Board {
  const { ops, errors } = parseDsl(source)
  assert.deepEqual(errors, [])
  const result = apply(board, ops, { by: 'agent', ...ctx })
  assert.deepEqual(result.errors, [])
  return result.board
}

function shape(board: Board, id: string) {
  const s = getShape(board, id)
  assert.ok(s, `missing shape ${id}`)
  return s
}

/** Applies line-format source and returns errors instead of failing. */
function errorsOf(board: Board, source: string): string[] {
  const { ops, errors } = parseDsl(source)
  return [...errors, ...apply(board, ops, { by: 'agent' }).errors]
}

test('agents: auto-detection from env, process names, normalization and styles', () => {
  assert.deepEqual(detectAgentFromEnv({ ANTIGRAVITY_AGENT: '1' }), { agent: 'antigravity', via: '$ANTIGRAVITY_AGENT' })
  assert.deepEqual(detectAgentFromEnv({ CODEX_THREAD_ID: 'thr_123' }), { agent: 'codex', via: '$CODEX_THREAD_ID' })
  assert.deepEqual(detectAgentFromEnv({ CLAUDECODE: '1' }), { agent: 'claude', via: '$CLAUDECODE' })
  assert.deepEqual(detectAgentFromEnv({ GEMINI_CLI: '1' }), { agent: 'gemini', via: '$GEMINI_CLI' })
  assert.deepEqual(detectAgentFromEnv({ CURSOR_AGENT: '1' }), { agent: 'cursor', via: '$CURSOR_AGENT' })
  assert.deepEqual(detectAgentFromEnv({ LIBRETA_AGENT: 'My Custom Bot', CLAUDECODE: '1' }), { agent: 'my-custom-bot', via: '$LIBRETA_AGENT' })
  assert.equal(detectAgentFromEnv({ ANTIGRAVITY_AGENT: '0' }), undefined)
  assert.equal(detectAgentFromProcessName('/usr/local/bin/codex'), 'codex')
  assert.equal(detectAgentFromProcessName('agy'), 'antigravity')
  assert.equal(detectAgentFromProcessName('zsh'), undefined)
  assert.equal(normalizeAgent('  OpenCode  '), 'opencode')
  assert.equal(agentLabel('antigravity'), 'Antigravity')
  assert.equal(agentLabel('opencode'), 'OpenCode')
  assert.equal(agentLabel('my-bot'), 'My Bot')
  assert.equal(agentStyle('codex').short, 'Cx')
  assert.notEqual(agentStyle('antigravity').light.ink, agentStyle('codex').light.ink)
})

test('dsl: shapes, arrows, updates, pen, waypoints, rounded boxes and read-view lines', () => {
  const { ops, errors } = parseDsl(`
    # a comment
    box api "API Gateway" blue rounded in=backend
    api -> db "writes" dashed via=(240,80;380,80)
    connect a9 web <-> api
    pen p1 (10,20;50,40;90,20) red
    update db text="Aurora" color=green
    box web "Web app" (120,260 200x80) grey pinned by=codex
    delete q1 q2
  `)
  assert.deepEqual(errors, [])
  assert.deepEqual(ops[0], { op: 'create', kind: 'box', id: 'api', text: 'API Gateway', color: 'blue', radius: 12, in: 'backend' })
  assert.deepEqual(ops[1], { op: 'connect', from: 'api', to: 'db', text: 'writes', stroke: 'dashed', via: [[240, 80], [380, 80]] })
  assert.deepEqual(ops[2], { op: 'connect', id: 'a9', from: 'web', to: 'api', heads: 'both' })
  assert.deepEqual(ops[3], { op: 'create', kind: 'pen', id: 'p1', points: [[10, 20], [50, 40], [90, 20]], color: 'red' })
  assert.deepEqual(ops[4], { op: 'update', id: 'db', text: 'Aurora', color: 'green' })
  assert.deepEqual(ops[5], { op: 'create', kind: 'box', id: 'web', text: 'Web app', at: [120, 260], w: 200, h: 80, color: 'grey' })
  assert.equal(ops.length, 8)
})

test('dsl: errors name the line and suggest fixes', () => {
  const { errors } = parseDsl('box a "A"\nbox b "B" rigth-of=a\nbxo c')
  assert.match(errors[0], /line 2: unknown key "rigth-of" — did you mean "right-of"\?/)
  assert.match(errors[1], /line 3: unknown command "bxo".*did you mean "box"/)
})

test('apply: unknown ids fail the whole batch with a suggestion', () => {
  const board = run(emptyBoard('t'), 'box cache "Redis"')
  const { ops } = parseDsl('box x "X"\nconnect cahce -> x')
  const result = apply(board, ops, { by: 'agent', where: (i) => `line ${i + 1}` })
  assert.equal(result.ok, false)
  assert.match(result.errors[0], /line 2 \(connect\): no shape "cahce" — did you mean "cache"\?/)
  assert.equal(result.board, board, 'nothing applied')
})

test('apply: shapes without positions never overlap', () => {
  const board = run(emptyBoard('t'), `
    box a "Alpha"
    box b "Beta"
    ellipse c "Gamma"
    diamond d "Decide?"
    sticky e "A note"
    text f "Some free text"
  `)
  assert.deepEqual(lint(board), [])
})

test('apply: a column frame restacks when a child is inserted', () => {
  let board = run(emptyBoard('t'), 'frame f "Stack" layout=col\nbox a "A" in=f\nbox c "C" in=f')
  const cBefore = shape(board, 'c').y
  board = run(board, 'box b "B" in=f after=a')
  assert.ok(shape(board, 'b').y > shape(board, 'a').y)
  assert.ok(shape(board, 'c').y > cBefore, 'c moved down to make room')
  const f = shape(board, 'f')
  assert.ok(shape(board, 'c').y + shape(board, 'c').h <= f.y + f.h, 'frame grew to hold it')
})

test('apply: newly created free-form frames auto-hug their children', () => {
  const board = run(emptyBoard('t'), `
    box existing "Existing" (0,0 140x60)
    frame flow "Auth flow"
    box a "Start" in=flow at=(0,400)
    box b "End" in=flow right-of=a gap=80
  `)
  const flow = shape(board, 'flow')
  const a = shape(board, 'a')
  const b = shape(board, 'b')
  assert.equal(flow.x, a.x - 30)
  assert.equal(flow.x + flow.w, b.x + b.w + 30)
  assert.ok(flow.y > 300, 'did not stretch from the top of the board')
  assert.deepEqual(lint(board), [])
})

test('apply: relative placement keeps clear of other shapes', () => {
  const board = run(emptyBoard('t'), 'box a "A" (0,0 120x60)\nbox blocker "B" (160,0 120x60)\nbox c "C" right-of=a')
  assert.ok(shape(board, 'c').x >= 280, 'slid past the blocker')
  assert.deepEqual(lint(board), [])
})

test('apply: layout frames reject explicit positions with a hint', () => {
  const board = run(emptyBoard('t'), 'frame f "F" layout=col\nbox a "A" in=f')
  const { ops } = parseDsl('box b "B" in=f right-of=a')
  const result = apply(board, ops, { by: 'agent' })
  assert.match(result.errors[0], /arranges its children \(layout=col\); use after\/before/)
})

test('apply: deleting a shape removes its arrows and says so', () => {
  let board = run(emptyBoard('t'), 'box a "A"\nbox b "B"\na -> b')
  const { ops } = parseDsl('delete b')
  const result = apply(board, ops, { by: 'agent' })
  board = result.board
  assert.equal(getShape(board, 'a1'), undefined)
  assert.match(result.notes[0], /also removed arrow a1/)
})

test('apply: does not overwrite unseen edits by the human or another agent', () => {
  let board = run(emptyBoard('t'), 'box db "Postgres"\nbox api "API"', { agent: 'antigravity' })
  const seen = board.rev
  board = run(board, 'update db text="Aurora"', { by: 'human' })
  board = run(board, 'update api text="Gateway"', { agent: 'codex' })
  const { ops } = parseDsl('update db text="MySQL" color=blue\nupdate api text="Proxy" color=green')
  const result = apply(board, ops, { by: 'agent', agent: 'antigravity', baseRev: seen })
  assert.equal(shape(result.board, 'db').text, 'Aurora')
  assert.equal(shape(result.board, 'db').color, 'blue', 'untouched fields still apply')
  assert.equal(shape(result.board, 'api').text, 'Gateway')
  assert.equal(shape(result.board, 'api').color, 'green')
  assert.match(result.notes[0], /skipped db\.text: the human/)
  assert.match(result.notes[1], /skipped api\.text: codex/)
})

test('apply: a human move pins the shape', () => {
  let board = run(emptyBoard('t'), 'box a "A"')
  board = run(board, 'move a at=(500,500)', { by: 'human' })
  assert.equal(shape(board, 'a').pinned, true)
})

test('arrows: route around obstacles and honor explicit via waypoints', () => {
  const board = run(emptyBoard('t'), 'box a "A" (0,0 120x60)\nbox mid "M" (200,0 120x60)\nbox b "B" (400,0 120x60)\na -> b')
  const route = routeArrow(board, shape(board, 'a1'))
  assert.ok(route.points.length > 2, 'bent around mid')
  assert.deepEqual(lint(board), [])

  let withVia = run(board, 'connect a2 a -> b via=(260,160)')
  const custom = routeArrow(withVia, shape(withVia, 'a2'))
  assert.deepEqual(custom.points[1], [260, 160])
  assert.match(readView(withVia), /via=\(260,160\)/)
  withVia = run(withVia, 'update a2 via=none')
  assert.equal(shape(withVia, 'a2').via, undefined)
})

test('view: read view, multi-agent authorship and change summaries', () => {
  let board = run(emptyBoard('Demo'), 'frame f "Group" layout=row\nbox a "A" in=f blue\nbox b "B" in=f\na -> b "calls"', { agent: 'antigravity' })
  const seen = board.rev
  board = run(board, 'update a text="Alpha"\nsticky n "hm?" (600,0)', { by: 'human' })
  board = run(board, 'box c "Cache" (100,400)', { agent: 'codex' })
  const view = readView(board, {
    viewer: 'antigravity',
    humanSince: { rev: seen, lines: humanChangesSince(board, seen) },
    othersSince: { rev: seen, byAgent: otherAgentChangesSince(board, seen, 'antigravity') },
  })
  assert.match(view, /^board "Demo" rev=3 · 5 shapes, 1 arrow/)
  assert.match(view, /\n {2}box a "Alpha" \(\d+,\d+ \d+x\d+\) blue by=antigravity/)
  assert.match(view, /box c "Cache" .* by=codex/)
  assert.match(view, /a1 a -> b "calls"/)
  assert.match(view, /human since rev 1:\n- a text "A" → "Alpha"\n- \+ sticky n "hm\?" .* · right of b, outside frame f/)
  assert.match(view, /codex since rev 1:\n- \+ box c "Cache"/)
})

test('view: a long text that only grew shows what was added', () => {
  let board = run(emptyBoard('t'), 'sticky q "Should we let anyone with a Google account in?"')
  board = run(board, 'update q text="Should we let anyone with a Google account in? -> YES"', { by: 'human' })
  assert.match(humanChangesSince(board, 1)[0], /^q text: appended " -> YES"$/)
})

test('ink: a zig-zag over a shape crosses it out; a closed loop circles it', () => {
  let board = run(emptyBoard('t'), 'box a "A" (0,0 200x100)\nbox b "B" (400,0 200x100)')
  const zigzag = Array.from({ length: 9 }, (_, i) => [20 + i * 20, i % 2 ? 80 : 20])
  const loop = Array.from({ length: 19 }, (_, i) => [500 + 130 * Math.cos((i * Math.PI) / 9), 50 + 80 * Math.sin((i * Math.PI) / 9)])
  board = apply(board, [{ op: 'create', kind: 'pen', id: 'p1', points: zigzag }, { op: 'create', kind: 'pen', id: 'p2', points: loop }], { by: 'human' }).board
  const view = readView(board)
  assert.match(view, /pen p1 .* crosses out a/)
  assert.match(view, /pen p2 .* circles b/)
})

test('revert: undo puts a change back, undoing the undo redoes it', () => {
  const before = run(emptyBoard('t'), 'frame f "F" layout=col\nbox a "A" in=f\nbox c "C" in=f')
  const after = run(before, 'box b "B" in=f after=a\nupdate a text="Alpha" color=blue\ndelete c')
  const undone = revert(after, after.log.at(-1)!, 'human')
  assert.deepEqual(undone.board.shapes.map((s) => [s.id, s.text, s.color, s.y]).sort(), before.shapes.map((s) => [s.id, s.text, s.color, s.y]).sort())
  const redone = revert(undone.board, undone.changeset!, 'human')
  assert.deepEqual(redone.board.shapes.map((s) => [s.id, s.text, s.y]).sort(), after.shapes.map((s) => [s.id, s.text, s.y]).sort())
})

test('revert: a human move that pinned a shape is fully undone', () => {
  let board = run(emptyBoard('t'), 'box a "A"')
  board = run(board, 'move a at=(500,500)', { by: 'human' })
  const undone = revert(board, board.log.at(-1)!, 'human').board
  assert.equal(shape(undone, 'a').pinned, undefined)
})

test('sizing: w alone fits the height to the text; h alone keeps the width', () => {
  let board = run(emptyBoard('t'), 'text n "a fairly long note that will need to wrap over several lines" w=150')
  const n = shape(board, 'n')
  assert.equal(n.w, 150)
  assert.ok(n.h >= 3 * 26, 'grew tall enough')
  assert.deepEqual(lint(board), [])
  board = run(board, 'update n text="short"')
  assert.ok(shape(board, 'n').h < n.h, 'shrinks back when the text gets shorter')
  board = run(board, 'update n h=200')
  assert.equal(shape(board, 'n').w, 150)
})

test('lint: characters the font cannot draw are reported', () => {
  const board = run(emptyBoard('t'), 'box a "step ① then ②"')
  assert.match(lint(board)[0].message, /can't draw \(① ②\)/)
})

test('frames: fit shrinks an explicit-size frame to hug its children', () => {
  let board = run(emptyBoard('t'), 'frame f "F" w=900 h=700\nbox a "A" in=f at=(100,120)')
  board = run(board, 'update f fit')
  const f = shape(board, 'f')
  assert.ok(f.w < 300 && f.h < 300, `got ${f.w}x${f.h}`)
  assert.deepEqual(lint(board), [])
})

test('view: removed and then restored (undo) is no change at all', () => {
  let board = run(emptyBoard('t'), 'box a "A"')
  const seen = board.rev
  board = run(board, 'delete a', { by: 'human' })
  board = revert(board, board.log.at(-1)!, 'human').board
  assert.deepEqual(humanChangesSince(board, seen), [])
})

test('placement: a frame below another stays put when a later shape is placed beside it', () => {
  const stickies = Array.from({ length: 6 }, (_, i) => `sticky t${i} "note ${i}" in=try`).join('\n')
  const board = run(emptyBoard('t'), `frame how "How" (100,100 800x300)\nframe try "Try" layout=grid cols=3 below=how align=start gap=60\n${stickies}\nbox side "Summary" right-of=try align=start gap=60`)
  assert.equal(shape(board, 'try').y, 100 + 300 + 60)
  assert.equal(shape(board, 'side').y, shape(board, 'try').y)
  assert.deepEqual(lint(board), [])
})

test('arrows: two arrows between the same shapes keep their labels apart', () => {
  const board = run(emptyBoard('t'), 'box a "A" (0,0 160x80)\nbox b "B" (600,0 160x80)\na -> b "what you changed"\nb -> a "read and apply"')
  assert.deepEqual(lint(board), [])
})

test('sizing: longer text in a fixed-size box makes it taller, never cut off', () => {
  let board = run(emptyBoard('t'), 'box b "Box" (0,0 160x80)')
  board = run(board, 'update b text="Box, renamed to something much longer"', { by: 'human' })
  assert.equal(shape(board, 'b').w, 160)
  assert.ok(shape(board, 'b').h > 80)
  assert.deepEqual(lint(board), [])
})

test('history: the board at an earlier rev, and restoring it as a new change', () => {
  let board = run(emptyBoard('t'), 'box a "A"', { agent: 'antigravity' })
  board = run(board, 'box b "B"\na -> b', { agent: 'codex' })
  board = run(board, 'update a text="Alpha"\ndelete b', { by: 'human' })
  assert.deepEqual(shapesAt(board, 1)!.map((s) => s.id), ['a'])
  assert.deepEqual(shapesAt(board, 2)!.map((s) => [s.id, s.text]), [['a', 'A'], ['b', 'B'], ['a1', '']])
  const restored = restore(board, 2, 'human')
  assert.equal(restored.changeset!.label, 'restore rev 2')
  assert.deepEqual(restored.board.shapes.map((s) => s.text).sort(), ['', 'A', 'B'])
  assert.equal(board.log[0].agent, 'antigravity')
  assert.equal(board.log[1].agent, 'codex')
  assert.equal(shapesAt(board, -1), undefined)
})

test('placement: frames stacked with below= share a left edge', () => {
  const board = run(emptyBoard('t'), 'frame a "Wide" w=700 h=200\nframe b "Narrow" w=300 h=160 below=a\nframe c "Mid" w=500 h=160 below=b')
  assert.equal(shape(board, 'b').x, shape(board, 'a').x)
  assert.equal(shape(board, 'c').x, shape(board, 'a').x)
})

test('placement: one side per direction, combined; beside a shape in a frame joins that frame', () => {
  let board = run(emptyBoard('t'), 'frame f "Page" w=600 h=300\nbox side "Side" in=f at=(30,80) w=100 h=150\ntext head "Header" in=f at=(200,70)')
  board = run(board, 'box main "Main" below=head right-of=side')
  const [main, side, head] = ['main', 'side', 'head'].map((id) => shape(board, id))
  assert.equal(main.parent, 'f', 'joined the frame of the shapes it was placed by')
  assert.equal(main.x, side.x + side.w + 40)
  assert.equal(main.y, head.y + head.h + 40)
  assert.match(errorsOf(board, 'box x "X" below=head above=side')[0], /one side per direction/)
  assert.match(errorsOf(board, 'box y "Y"\nbox z "Z" in=f below=y')[0], /y is on the board, outside any frame but z is in frame f/)
})

test('arrows: straight goes through what is in the way, and lint accepts it', () => {
  const board = run(emptyBoard('t'), 'box a "A" at=(0,0)\nbox wall "Wall" at=(200,0)\nbox b "B" at=(400,0)\nconnect l a -- b straight')
  assert.equal(routeArrow(board, shape(board, 'l')).points.length, 2)
  assert.deepEqual(lint(board), [])
  assert.match(readView(board), /l a -- b straight/)
})

test('groups: lay out their children and draw nothing (no title, no padding)', () => {
  const board = run(emptyBoard('t'), 'group row layout=row\nellipse dot "" w=14 h=14 in=row\ntext t "Order created" in=row\nbox tag "sent" rounded size=s in=row')
  const [row, dot, tag] = ['row', 'dot', 'tag'].map((id) => shape(board, id))
  assert.equal(row.x, dot.x, 'no padding')
  assert.equal(row.x + row.w, tag.x + tag.w)
  assert.equal(row.layout, 'row')
  assert.match(errorsOf(board, 'group g "Title"')[0], /a group draws nothing/)
  assert.match(readView(board), /^group row \(/m)
})

test('icons: unknown names suggest one; an icon makes room for itself', () => {
  const board = run(emptyBoard('t'), 'box a "Alerts"\nbox b "Alerts" icon=bell')
  assert.ok(shape(board, 'b').w > shape(board, 'a').w)
  assert.match(errorsOf(board, 'box c "C" icon=bel')[0], /no icon "bel" — did you mean "bell"\?/)
  const removed = run(board, 'update b icon=none')
  assert.equal(shape(removed, 'b').icon, undefined)
})

test('mono: monospace text is measured per character and keeps its indentation', () => {
  const board = run(emptyBoard('t'), 'text code "{\\n  \\"ok\\": true\\n}" font=mono')
  const code = shape(board, 'code')
  assert.equal(code.w, 150, 'the longest line, 12 characters × 0.6 × 20px, rounded up to 10')
  assert.match(readView(board), /font=mono/)
  assert.deepEqual(parseDsl(readView(board).split('\n')[2]).errors, [])
})

test('read view: shapes round-trip cleanly back into apply', () => {
  const source = 'frame sec "Events" layout=col\ngroup r layout=row in=sec\nbox tag "200 OK" green rounded icon=circle-check in=r\ntext t "order.created" font=mono in=r\nbox x "X" right-of=sec\nbox y "Y" below=x\nconnect l x -- y straight\nconnect c x -> y via=(500,120)'
  const board = run(emptyBoard('t'), source, { agent: 'antigravity' })
  const lines = readView(board).split('\n').slice(2).map((l) => l.trim().replace(/\(\S+ \S+\)/, ''))
  const again = run(emptyBoard('t'), lines.join('\n'), { agent: 'codex' })
  for (const s of board.shapes) {
    const t = shape(again, s.id)
    for (const k of ['kind', 'text', 'color', 'fill', 'size', 'radius', 'group', 'icon', 'font', 'route', 'via', 'layout'] as const) {
      assert.deepEqual(t[k], s[k], `${s.id}.${k}`)
    }
  }
})

test('debounce: fires once after a quiet period, and every poke restarts the wait', () => {
  mock.timers.enable({ apis: ['setTimeout', 'Date'] })
  try {
    let fired = 0
    const quiet = debounce(5000, () => fired++)
    quiet.poke()
    mock.timers.tick(4000)
    quiet.poke()
    assert.equal(quiet.due, Date.now() + 5000)
    mock.timers.tick(4999)
    assert.equal(fired, 0)
    mock.timers.tick(1)
    assert.equal(fired, 1)
    assert.equal(quiet.due, undefined)
    mock.timers.tick(60_000)
    assert.equal(fired, 1, 'once per burst')

    quiet.poke()
    quiet.flush()
    assert.equal(fired, 2)
    quiet.flush()
    assert.equal(fired, 2, 'nothing pending, nothing sent')
    quiet.poke()
    quiet.cancel()
    mock.timers.tick(10_000)
    assert.equal(fired, 2)
  } finally {
    mock.timers.reset()
  }
})

test('status: multi-agent presence sorting and status lines', () => {
  const now = 1_000_000
  const a = (patch: Partial<AgentStatus>): AgentStatus => ({ name: 'antigravity', listening: false, drawing: false, unseen: 0, ...patch })
  const line = (patch: Partial<AgentStatus>) => statusLine(a(patch), 'Antigravity', now)?.text
  assert.equal(line({ drawing: true, unseen: 2 }), 'Antigravity is drawing…')
  assert.equal(line({ last: { what: 'drew', at: now - 1000 } }), 'Antigravity is drawing…', 'briefly after a change lands')
  assert.equal(line({ listening: true, unseen: 2, due: now + 2400 }), 'Antigravity sees your 2 edits in 3 s')
  assert.equal(line({ unseen: 1, last: { what: 'looked', at: now - 5000 } }), "1 edit Antigravity hasn't seen yet")
  assert.equal(line({ listening: true, last: { what: 'saw', at: now - 4000, edits: 1 } }), 'Antigravity saw your edit · 4 s ago')
  assert.equal(line({ listening: true, last: { what: 'saw', at: now - 120_000, edits: 3 } }), 'Antigravity · listening', 'old news while listening')
  assert.equal(line({ last: { what: 'saw', at: now - 120_000, edits: 3 } }), 'Antigravity saw your 3 edits · 2 min ago')
  assert.equal(line({ listening: true }), 'Antigravity · listening')
  assert.equal(line({ last: { what: 'drew', at: now - 7000 } }), 'Antigravity drew 7 s ago')
  assert.equal(line({ unseen: 4, last: { what: 'looked', at: now - 2 * 3600_000 } }), undefined, 'an agent gone for hours drops out')
  assert.equal(line({}), undefined)

  const list = [
    a({ name: 'codex', last: { what: 'looked', at: now - 5000 } }),
    a({ name: 'claude', last: { what: 'looked', at: now - 2 * 3600_000 } }),
    a({ name: 'antigravity', listening: true }),
    a({ name: 'gemini', drawing: true }),
  ]
  assert.deepEqual(activeAgents(list, now).map((x) => x.name), ['gemini', 'antigravity', 'codex'])
  assert.equal(leadAgent(list)?.name, 'gemini')
})
