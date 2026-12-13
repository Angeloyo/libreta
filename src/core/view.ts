// What an agent reads: a compact text view of the board, plus plain-language summaries
// of what changed. Defaults (black, no fill, solid, size m) are left out to keep it short.

import { round10, type Point } from './geometry.ts'
import { penMeaning } from './ink.ts'
import type { Problem } from './lint.ts'
import { childrenOf, getShape, imageScale, type Board, type Change, type Changeset, type End, type Rect, type Shape } from './model.ts'

export type Detail = 'outline' | 'normal' | 'full'

export interface Presence {
  view?: Rect
  selection?: string[]
  cursor?: Point
}

const q = (text: string) => JSON.stringify(text)
const box = (r: Rect) => `(${round10(r.x)},${round10(r.y)} ${round10(r.w)}x${round10(r.h)})`

function endName(end: End | undefined): string {
  if (!end) return '?'
  return 'id' in end ? end.id : `(${round10(end.x)},${round10(end.y)})`
}

export function arrowLink(s: Shape): string {
  const link = s.heads === 'both' ? '<->' : s.heads === 'none' ? '--' : '->'
  return `${endName(s.from)} ${link} ${endName(s.to)}`
}

const DEFAULT_COLOR: Record<string, string> = { sticky: 'yellow', frame: 'grey' }

/** What a shape is called in the line format: its kind, or `group` for invisible layout frames. */
export function kindName(s: Shape): string {
  return s.kind === 'frame' && s.group ? 'group' : s.kind
}

/**
 * One line describing a shape, e.g. `box api "API Gateway" (560,140 240x80) blue`.
 * With the board, pen strokes say what they mark ("circles web"). Defaults are left out.
 */
export function describe(s: Shape, opts: { detail?: Detail; withParent?: boolean; board?: Board; assets?: string; viewer?: string; showAgents?: boolean } = {}): string {
  const detail = opts.detail ?? 'normal'
  const image = s.parent && opts.board ? getShape(opts.board, s.parent) : undefined
  const onImage = image?.kind === 'image'
  const parts: string[] = s.kind === 'arrow' ? [s.id, arrowLink(s)] : [kindName(s), s.id]
  if (s.text) parts.push(q(s.text))
  if (s.src) parts.push(q(opts.assets ? `${opts.assets}/${s.src}` : s.src))
  if (onImage) parts.push(`in=${image.id}`)
  if (s.kind !== 'arrow' && detail !== 'outline') parts.push(onImage ? `rect=${pixels(s, image)}` : box(s))
  if (s.color !== (DEFAULT_COLOR[s.kind] ?? 'black')) parts.push(s.color)
  if (s.fill !== 'none') parts.push(`fill=${s.fill}`)
  if (s.stroke !== 'solid') parts.push(s.stroke)
  if (s.size !== 'm') parts.push(`size=${s.size}`)
  if (s.radius) parts.push(s.radius === 12 ? 'rounded' : `radius=${s.radius}`)
  if (s.route) parts.push(s.route)
  if (s.via?.length) parts.push(`via=(${s.via.map(([x, y]) => `${round10(x)},${round10(y)}`).join(';')})`)
  if (s.icon) parts.push(`icon=${s.icon}`)
  if (s.font) parts.push(`font=${s.font}`)
  if (s.kind === 'frame') {
    if (s.layout && s.layout !== 'none') parts.push(`layout=${s.layout}`)
    if (s.spacing !== undefined) parts.push(`spacing=${s.spacing}`)
    if (s.cols !== undefined) parts.push(`cols=${s.cols}`)
  }
  if (s.kind === 'pen') {
    const meaning = opts.board && penMeaning(opts.board, s)
    if (meaning) parts.push(meaning)
    if (detail === 'full') parts.push(`${s.points?.length ?? 0} points`)
  }
  if (opts.withParent && s.parent && !onImage) parts.push(`in ${s.parent}`)
  if (s.by === 'human') parts.push('by=human')
  else if (s.agent && (opts.showAgents || (opts.viewer && s.agent !== opts.viewer))) parts.push(`by=${s.agent}`)
  if (s.pinned) parts.push('pinned')
  return parts.join(' ')
}

function pixels(s: Shape, image: Shape): string {
  const k = imageScale(image)
  const [x, y, w, h] = [s.x - image.x, s.y - image.y, s.w, s.h].map((v) => Math.round(v / k))
  return `(${x},${y} ${w}x${h})`
}

export interface ReadOptions {
  /** How to name the board (its path in the library). Default: its name. */
  title?: string
  detail?: Detail
  /** Only these shapes (and arrows between them). Default: everything. */
  only?: Set<string>
  presence?: Presence
  problems?: Problem[]
  /** Changes the human made that the agent hasn't seen yet. */
  humanSince?: { rev: number; lines: string[] }
  /** Changes other agents made that this agent hasn't seen yet. */
  othersSince?: { rev: number; byAgent: { agent: string; lines: string[] }[] }
  /** The agent reading the board (so shapes by other agents carry `by=<agent>`). */
  viewer?: string
  assets?: string
}

export function readView(board: Board, opts: ReadOptions = {}): string {
  const detail = opts.detail ?? 'normal'
  const visible = (s: Shape) => !opts.only || opts.only.has(s.id)
  const shapes = board.shapes.filter((s) => s.kind !== 'arrow')
  const arrows = board.shapes.filter((s) => s.kind === 'arrow' && visible(s))
  const distinctAgents = new Set(board.shapes.map((s) => s.agent).filter(Boolean))
  const showAgents = distinctAgents.size > 1
  const lines: string[] = []

  const shown = shapes.filter(visible).length
  const count = `${shown} shape${shown === 1 ? '' : 's'}, ${arrows.length} arrow${arrows.length === 1 ? '' : 's'}${opts.only ? ' in scope' : ''}`
  lines.push(`board ${q(opts.title ?? board.name)} rev=${board.rev} · ${board.shapes.length ? count : 'empty'}`)
  lines.push(opts.presence ? presenceLine(opts.presence) : 'human: no browser is showing this board')

  const walk = (parent: string | undefined, indent: string) => {
    for (const s of shapes.filter((s) => s.parent === parent)) {
      const hasVisibleChild = childrenOf(board, s.id).some((c) => visible(c))
      if (!visible(s) && !hasVisibleChild) {
        walk(s.id, indent + '  ')
        continue
      }
      lines.push(indent + describe(s, { detail, board, assets: opts.assets, viewer: opts.viewer, showAgents }))
      walk(s.id, indent + '  ')
    }
  }
  walk(undefined, '')
  for (const a of arrows) lines.push(describe(a, { detail, viewer: opts.viewer, showAgents }))

  if (opts.problems) lines.push(...problemLines(opts.problems))
  if (opts.humanSince) lines.push(...humanLines(opts.humanSince.rev, opts.humanSince.lines))
  if (opts.othersSince) {
    for (const { agent, lines: agentLines } of opts.othersSince.byAgent) {
      if (agentLines.length) lines.push(`${agent} since rev ${opts.othersSince.rev}:`, ...agentLines.map((l) => `- ${l}`))
    }
  }
  return lines.join('\n')
}

function presenceLine(p: Presence): string {
  const parts = ['human:']
  if (p.view) parts.push(`viewing ${box(p.view)}`)
  parts.push(p.selection?.length ? `· selected [${p.selection.join(', ')}] ("this" = selection)` : '· nothing selected')
  return parts.join(' ')
}

export function problemLines(problems: Problem[]): string[] {
  if (!problems.length) return ['problems: none']
  const shown = problems.slice(0, 12).map((p) => `- ${p.message}`)
  if (problems.length > 12) shown.push(`- ...and ${problems.length - 12} more (libreta read shows all)`)
  return ['problems:', ...shown]
}

export function humanLines(rev: number, lines: string[]): string[] {
  if (!lines.length) return [`human since rev ${rev}: no changes`]
  return [`human since rev ${rev}:`, ...lines.map((l) => `- ${l}`)]
}

// ---- Change summaries ----

/** Merges a run of changesets into one change per shape: first before, last after. */
function merge(changesets: Changeset[]): Change[] {
  const byId = new Map<string, Change>()
  for (const cs of changesets) {
    for (const c of cs.changes) {
      const prev = byId.get(c.id)
      if (!prev) {
        byId.set(c.id, structuredClone(c))
        continue
      }
      if (prev.type === 'add' && c.type === 'remove') byId.delete(c.id)
      else if (prev.type === 'add') prev.after = { ...prev.after, ...c.after }
      else if (prev.type === 'remove' && c.type === 'add') {
        const [before, after] = [prev.before as Record<string, unknown>, c.after as Record<string, unknown>]
        const keys = [...new Set([...Object.keys(before), ...Object.keys(after)])].filter((k) => JSON.stringify(before[k]) !== JSON.stringify(after[k]))
        if (!keys.length) byId.delete(c.id)
        else byId.set(c.id, { id: c.id, type: 'update', before: Object.fromEntries(keys.map((k) => [k, before[k] ?? null])), after: Object.fromEntries(keys.map((k) => [k, after[k] ?? null])) })
      } else if (c.type === 'remove') byId.set(c.id, { id: c.id, type: 'remove', before: { ...c.before, ...prev.before } })
      else {
        prev.before = { ...c.before, ...prev.before }
        prev.after = { ...c.after, ...prev.after }
      }
    }
  }
  return [...byId.values()]
}

const pos = (x: unknown, y: unknown) => `(${round10(Number(x))},${round10(Number(y))})`

function describeUpdate(c: Change, board: Board): string | undefined {
  const b = c.before as Record<string, unknown>
  const a = c.after as Record<string, unknown>
  const now = getShape(board, c.id)
  const parts: string[] = []
  const changed = (k: string) => k in a && JSON.stringify(a[k]) !== JSON.stringify(b[k])
  if (changed('text')) {
    const [before, after] = [String(b.text ?? ''), String(a.text ?? '')]
    if (before.length >= 30 && after.startsWith(before)) parts.push(`text: appended ${q(after.slice(before.length))}`)
    else parts.push(`text ${q(before)} → ${q(after)}`)
  }
  if (changed('parent')) parts.push(a.parent ? `moved into ${a.parent}` : `moved out of ${b.parent}`)
  else if (changed('x') || changed('y')) {
    const [bx, by] = [b.x ?? now?.x, b.y ?? now?.y]
    const [ax, ay] = [a.x ?? now?.x, a.y ?? now?.y]
    if (pos(bx, by) !== pos(ax, ay)) parts.push(`moved ${pos(bx, by)} → ${pos(ax, ay)}`)
  }
  const refitted = changed('text') && !!now?.auto
  if ((changed('w') || changed('h')) && now?.kind !== 'pen' && !refitted) {
    const size = (w: unknown, h: unknown) => `${round10(Number(w))}x${round10(Number(h))}`
    const from = size(b.w ?? now?.w, b.h ?? now?.h)
    const to = size(a.w ?? now?.w, a.h ?? now?.h)
    if (from !== to) parts.push(`resized ${from} → ${to}`)
  }
  for (const k of ['color', 'fill', 'stroke', 'size', 'radius', 'layout', 'spacing', 'cols', 'heads', 'route', 'via', 'icon', 'font', 'src']) {
    if (changed(k)) parts.push(`${k} ${b[k] ?? 'default'} → ${a[k] ?? 'default'}`)
  }
  if ((changed('from') || changed('to')) && now) parts.push(`now ${arrowLink(now)}`)
  if (changed('points')) parts.push('redrawn')
  return parts.length ? `${c.id} ${parts.join(' · ')}` : undefined
}

const GEOMETRY = new Set(['x', 'y', 'w', 'h'])

/** Plain-language lines for what a run of changesets did, e.g. `api text "API" → "Gateway"`. */
export function summarize(board: Board, changesets: Changeset[], limit = 12): string[] {
  const lines: string[] = []
  const rearranged = new Map<string, string[]>()
  const isLayout = (id?: string) => {
    const f = id ? getShape(board, id) : undefined
    return !!f && f.kind === 'frame' && !!f.layout && f.layout !== 'none'
  }
  const changes = merge(changesets)
  for (const c of changes) {
    if (c.type === 'add') {
      const s = getShape(board, c.id) ?? (c.after as Shape)
      const near = s.by === 'human' && s.kind !== 'pen' && s.kind !== 'arrow' && !isLayout(s.parent) ? whereIs(board, s) : undefined
      lines.push(`+ ${describe(s, { withParent: true, board })}${near ? ` · ${near}` : ''}`)
    } else if (c.type === 'remove') {
      const s = c.before as Shape
      lines.push(`- ${s.kind === 'arrow' ? `arrow ${s.id} ${arrowLink(s)}` : `${kindName(s)} ${s.id}${s.text ? ' ' + q(s.text) : ''}`}`)
    } else {
      const s = getShape(board, c.id)
      const keys = Object.keys(c.after ?? {})
      const onlyGeometry = keys.every((k) => GEOMETRY.has(k) || k === 'auto')
      const frameMoved = s && isLayout(s.id) && (keys.includes('x') || keys.includes('y'))
      if (onlyGeometry && s && !frameMoved && (isLayout(s.parent) || isLayout(s.id))) {
        const frame = isLayout(s.parent) ? s.parent! : s.id
        rearranged.set(frame, [...(rearranged.get(frame) ?? []), ...(frame === s.id ? [] : [s.id])])
        continue
      }
      const line = describeUpdate(c, board)
      if (line) lines.push(line)
    }
  }
  for (const [frame, ids] of rearranged) {
    lines.push(!ids.length ? `${frame} resized to fit` : `${frame} rearranged its children (${ids.join(', ')} shifted)`)
  }
  if (lines.length > limit) return [...lines.slice(0, limit), `...and ${lines.length - limit} more`]
  return lines
}

/** Where a new shape sits relative to its closest neighbour (within 200px). */
function whereIs(board: Board, s: Shape): string | undefined {
  const gapX = (o: Shape) => Math.max(0, o.x - (s.x + s.w), s.x - (o.x + o.w))
  const gapY = (o: Shape) => Math.max(0, o.y - (s.y + s.h), s.y - (o.y + o.h))
  const others = board.shapes.filter((o) => o !== s && o.kind !== 'arrow' && o.kind !== 'pen' && o.kind !== 'frame' && o.parent !== s.id)
  const best = others.map((o) => ({ o, d: Math.hypot(gapX(o), gapY(o)) })).sort((a, b) => a.d - b.d)[0]
  if (!best || best.d > 200) return undefined
  const o = best.o
  const side =
    gapX(o) >= gapY(o) ? (s.x >= o.x + o.w ? 'right of' : s.x + s.w <= o.x ? 'left of' : 'on') : s.y >= o.y + o.h ? 'below' : 'above'
  const outside = o.parent && o.parent !== s.parent ? `, outside frame ${o.parent}` : ''
  return `${side === 'on' ? 'on top of' : side} ${o.id}${outside}`
}

/** Human changesets after `rev`, summarized. */
export function humanChangesSince(board: Board, rev: number, limit = 12): string[] {
  return summarize(board, board.log.filter((cs) => cs.rev > rev && cs.by === 'human'), limit)
}

/** Changesets made by other named agents after `rev`, grouped by agent. */
export function otherAgentChangesSince(board: Board, rev: number, viewer?: string, limit = 12): { agent: string; lines: string[] }[] {
  const byAgent = new Map<string, Changeset[]>()
  for (const cs of board.log) {
    if (cs.rev <= rev || cs.by !== 'agent') continue
    const name = cs.agent ?? 'agent'
    if (viewer && name === viewer) continue
    byAgent.set(name, [...(byAgent.get(name) ?? []), cs])
  }
  return [...byAgent.entries()]
    .map(([agent, list]) => ({ agent, lines: summarize(board, list, limit) }))
    .filter((entry) => entry.lines.length > 0)
}
