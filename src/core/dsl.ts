// The line format for `libreta apply`. It mirrors what `libreta read` prints, so a line copied
// from the read view is a valid create:
//
//   frame backend "Backend" layout=col
//   box cache "Redis" in=backend after=api blue rounded
//   connect api -> cache "reads" dashed        (or just: api -> cache "reads")
//   a -> b via=(260,120;420,120)
//   pen p1 (0,0;40,20;80,0) red
//   update db text="Aurora" color=green
//   update backend fit
//   move web right-of=backend
//   delete q1

import { parseOps, type Op } from './ops.ts'
import { didYouMean } from './suggest.ts'

const KINDS = ['box', 'ellipse', 'diamond', 'text', 'sticky', 'frame', 'image', 'pen']
const COMMANDS = [...KINDS, 'group', 'connect', 'update', 'move', 'delete']
const COLORS = ['black', 'grey', 'blue', 'violet', 'green', 'yellow', 'orange', 'red', 'pink']
const STROKES = ['solid', 'dashed', 'dotted']
const LINKS: Record<string, string> = { '->': 'end', '<->': 'both', '--': 'none' }
const KEYS = [
  'in', 'after', 'before', 'right-of', 'left-of', 'above', 'below', 'near', 'gap', 'align', 'at', 'rect', 'by', 'src',
  'w', 'h', 'text', 'color', 'fill', 'stroke', 'size', 'layout', 'spacing', 'cols', 'heads', 'from', 'to', 'route', 'via',
  'points', 'radius', 'icon', 'font',
]
const BY_TAG = /^by=[A-Za-z0-9._-]+$/ // annotations the read view prints (by=human, by=codex, ...)

const TOKEN = /"(?:[^"\\]|\\.)*"|\([^)]*\)|[^\s=]+=(?:"(?:[^"\\]|\\.)*"|\([^)]*\)|\S+)|\S+/g

function value(raw: string): unknown {
  if (raw.startsWith('"')) return JSON.parse(raw)
  const nums = raw.startsWith('(') ? raw.slice(1, -1).trim().split(/\s*,\s*|\s+|x/) : raw.split(',')
  if ((nums.length === 2 || nums.length === 4) && nums.every((n) => n.trim() !== '' && !isNaN(Number(n)))) return nums.map(Number)
  if (raw !== '' && !isNaN(Number(raw))) return Number(raw)
  return raw
}

/** `(x1,y1;x2,y2;...)` point list for `via=` waypoints and `pen` strokes. */
function pointList(raw: string): number[][] {
  const inner = raw.startsWith('(') && raw.endsWith(')') ? raw.slice(1, -1).trim() : raw.trim()
  if (!inner) return []
  return inner.split(';').map((part) => {
    const nums = part.trim().split(/\s*,\s*|\s+/).map(Number)
    if (nums.length < 2 || nums.length > 3 || nums.some(Number.isNaN)) {
      throw new Error(`expected points like (100,200;300,200), got "${raw}"`)
    }
    return nums
  })
}

/** `(x,y wxh)` or `(x,y)` as printed by the read view. */
function geometry(token: string): Record<string, number> | undefined {
  const m = token.match(/^\((-?[\d.]+),\s*(-?[\d.]+)(?:\s+([\d.]+)x([\d.]+))?\)$/)
  if (!m) return undefined
  const out: Record<string, number> = { x: Number(m[1]), y: Number(m[2]) }
  if (m[3]) Object.assign(out, { w: Number(m[3]), h: Number(m[4]) })
  return out
}

/** Parses the line format into ops. Errors name the line they're on; `lines[i]` is op i's line. */
export function parseDsl(source: string): { ops: Op[]; errors: string[]; lines: number[] } {
  const raw: Record<string, unknown>[] = []
  const lineOf: number[] = []
  const errors: string[] = []

  source.split('\n').forEach((text, i) => {
    const line = text.trim()
    if (!line || line.startsWith('#')) return
    try {
      for (const op of parseLine(line.match(TOKEN) ?? [])) {
        raw.push(op)
        lineOf.push(i + 1)
      }
    } catch (e) {
      errors.push(`line ${i + 1}: ${(e as Error).message}`)
    }
  })
  const parsed = parseOps(raw, (i) => `line ${lineOf[i]}`)
  return { ops: parsed.ops, errors: [...errors, ...parsed.errors], lines: lineOf }
}

function parseLine(tokens: string[]): Record<string, unknown>[] {
  const [head, ...rest] = tokens
  if (head === 'delete') return rest.map((id) => ({ op: 'delete', id }))

  const op: Record<string, unknown> = {}
  let args = rest
  if (KINDS.includes(head)) Object.assign(op, { op: 'create', kind: head })
  else if (head === 'group') Object.assign(op, { op: 'create', kind: 'frame', group: true })
  else if (head === 'update' || head === 'move') {
    if (!rest[0]) throw new Error(`${head} needs a shape id`)
    Object.assign(op, { op: head, id: rest[0] })
    args = rest.slice(1)
  } else if (head === 'connect' || LINKS[tokens[1]] || LINKS[tokens[2]]) {
    args = head === 'connect' ? rest : tokens
    if (args[2] && LINKS[args[2]] && !LINKS[args[1]]) {
      op.id = args[0]
      args = args.slice(1)
    }
    const [from, link, to] = args
    if (!from || !LINKS[link] || !to) throw new Error('connect needs: connect <from> -> <to>')
    Object.assign(op, { op: 'connect', from: value(from), to: value(to) })
    if (link !== '->') op.heads = LINKS[link]
    args = args.slice(3)
  } else {
    throw new Error(`unknown command "${head}" — start a line with a shape (${[...KINDS, 'group'].join(', ')}), connect, update, move or delete${didYouMean(head, COMMANDS)}`)
  }

  for (let i = 0; i < args.length; i++) {
    const token = args[i]
    if (token === 'pinned' || BY_TAG.test(token)) continue
    if (token.startsWith('"')) {
      op[op.kind === 'image' ? 'src' : 'text'] = JSON.parse(token)
      continue
    }
    if (op.kind === 'pen' && token.startsWith('(') && token.includes(';')) {
      op.points = pointList(token)
      continue
    }
    const geo = geometry(token)
    if (geo) {
      op.at = [geo.x, geo.y]
      if (geo.w !== undefined) Object.assign(op, { w: geo.w, h: geo.h })
      continue
    }
    if (token === 'fit' && op.op === 'update') op.fit = true
    else if (token === 'rounded') op.radius = 12
    else if (COLORS.includes(token)) op.color = token
    else if (STROKES.includes(token)) op.stroke = token
    else if (token === 'straight') op.route = 'straight'
    else if (token === 'in' && args[i + 1]) op.in = args[++i] === 'none' ? null : args[i]
    else if (token.includes('=')) {
      const at = token.indexOf('=')
      const key = token.slice(0, at)
      const val = token.slice(at + 1)
      if (!KEYS.includes(key)) throw new Error(`unknown key "${key}"${didYouMean(key, KEYS)}`)
      if (key === 'points' || key === 'via') op[key] = val === 'none' ? [] : pointList(val)
      else op[key.replace('-', '_')] = key === 'in' && val === 'none' ? null : value(val)
    } else if (op.op === 'create' && op.id === undefined && op.text === undefined && op.src === undefined && /^[A-Za-z][\w-]*$/.test(token)) {
      op.id = token
    } else {
      throw new Error(`don't know what "${token}" means here`)
    }
  }
  for (const key of ['text', 'src', 'in', 'after', 'before', 'right_of', 'left_of', 'above', 'below', 'near']) {
    if (typeof op[key] === 'number') op[key] = String(op[key])
  }
  return [op]
}
