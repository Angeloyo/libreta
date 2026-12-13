// The board library: folders and boards as they are on disk. Create, rename (double-click),
// drag boards into folders, and delete (to the trash).

import { useEffect, useRef, useState, type DragEvent, type KeyboardEvent } from 'react'
import type { Entry } from '../server/library.ts'
import { BoardIcon, BrandMark, ChevronIcon, CloseIcon, FolderIcon, PlusIcon, SearchIcon, SidebarIcon } from './icons.tsx'
import { libraryAction, toHash } from './store.ts'

type Naming = { kind: 'board' | 'folder'; parent: string } | { kind: 'rename'; entry: Entry }
type Sort = 'recent' | 'az'

const COLLAPSED_KEY = 'libreta.collapsed'
function loadCollapsed(): Set<string> {
  try {
    return new Set(JSON.parse(localStorage.getItem(COLLAPSED_KEY) ?? '[]'))
  } catch {
    return new Set()
  }
}

const SORT_KEY = 'libreta.sort'
function loadSort(): Sort {
  try {
    return localStorage.getItem(SORT_KEY) === 'az' ? 'az' : 'recent'
  } catch {
    return 'recent'
  }
}

function ago(time: number): string {
  const now = new Date()
  const then = new Date(time)
  const mins = Math.floor((now.getTime() - time) / 60_000)
  if (mins < 1) return 'now'
  if (mins < 60) return `${mins}m`
  if (then.toDateString() === now.toDateString()) return `${Math.floor(mins / 60)}h`
  if (then.toDateString() === new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1).toDateString()) return 'Yesterday'
  return then.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: then.getFullYear() === now.getFullYear() ? undefined : 'numeric' })
}

const boardsIn = (entries: Entry[]): Entry[] => entries.flatMap((e) => (e.type === 'board' ? [e] : boardsIn(e.children ?? [])))
const MOD_KEY = navigator.userAgent.includes('Mac') ? '⌘K' : 'Ctrl K'

interface SidebarProps {
  library: Entry[]
  current?: string
  open: boolean
  onClose: () => void
  /** Incremented externally (e.g. empty state CTA) to start creating a new board. */
  createSignal?: number
}

export function Sidebar({ library, current, open, onClose, createSignal = 0 }: SidebarProps) {
  const [naming, setNaming] = useState<Naming>()
  const [confirming, setConfirming] = useState<string>()
  const [error, setError] = useState<string>()
  const [collapsed, setCollapsed] = useState(loadCollapsed)
  const [dropTarget, setDropTarget] = useState<string>()
  const [sort, setSort] = useState(loadSort)
  const [query, setQuery] = useState('')
  const [, setTick] = useState(0)
  const searchBox = useRef<HTMLInputElement>(null)
  const lastSignal = useRef(createSignal)

  useEffect(() => {
    if (createSignal !== lastSignal.current) {
      lastSignal.current = createSignal
      setNaming({ kind: 'board', parent: '' })
    }
  }, [createSignal])

  useEffect(() => {
    const timer = setInterval(() => setTick((n) => n + 1), 60_000)
    const onKey = (e: globalThis.KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        searchBox.current?.select()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => {
      clearInterval(timer)
      window.removeEventListener('keydown', onKey)
    }
  }, [])

  const chooseSort = (next: Sort) => {
    setSort(next)
    try {
      localStorage.setItem(SORT_KEY, next)
    } catch {}
  }

  const compare = (a: Entry, b: Entry) =>
    a.type !== b.type ? (a.type === 'folder' ? -1 : 1) : sort === 'recent' && a.type === 'board' ? b.updated - a.updated : a.name.localeCompare(b.name)

  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  const shown = words.length ? boardsIn(library).filter((e) => words.every((w) => e.name.toLowerCase().includes(w))).sort(compare) : library

  const run = async (action: string, body: { path?: string; to?: string }) => {
    try {
      setError(undefined)
      return await libraryAction(action, body)
    } catch (e) {
      setError((e as Error).message)
    }
  }

  const toggle = (path: string) => {
    const next = new Set(collapsed)
    if (next.has(path)) next.delete(path)
    else next.add(path)
    setCollapsed(next)
    try {
      localStorage.setItem(COLLAPSED_KEY, JSON.stringify([...next]))
    } catch {}
  }

  const submitName = async (value: string) => {
    const n = naming
    setNaming(undefined)
    if (!n || !value.trim()) return
    if (n.kind === 'rename') {
      const parent = n.entry.path.split('/').slice(0, -1).join('/')
      const to = parent ? `${parent}/${value.trim()}` : value.trim()
      const text = await run('mv', { path: n.entry.path, to })
      if (text && n.entry.path === current) location.hash = toHash(to)
      return
    }
    const path = n.parent ? `${n.parent}/${value.trim()}` : value.trim()
    const text = await run(n.kind === 'board' ? 'new' : 'mkdir', { path })
    if (text && n.kind === 'board') location.hash = toHash(path)
  }

  const drop = async (e: DragEvent, folder: string) => {
    e.preventDefault()
    setDropTarget(undefined)
    const path = e.dataTransfer.getData('text/libreta-path')
    if (!path || path === folder || folder.startsWith(path + '/')) return
    const name = path.split('/').pop()!
    if ((path.split('/').slice(0, -1).join('/') || '') === folder) return
    await run('mv', { path, to: folder ? `${folder}/${name}` : name })
  }

  const dropProps = (folder: string) => ({
    onDragOver: (e: DragEvent) => {
      e.preventDefault()
      e.stopPropagation()
      setDropTarget(folder)
    },
    onDragLeave: () => setDropTarget(undefined),
    onDrop: (e: DragEvent) => {
      e.stopPropagation()
      drop(e, folder)
    },
  })

  const nameInput = (initial: string) => (
    <input
      className="name-input"
      autoFocus
      defaultValue={initial}
      onFocus={(e) => e.target.select()}
      onBlur={(e) => submitName(e.target.value)}
      onKeyDown={(e: KeyboardEvent<HTMLInputElement>) => {
        if (e.key === 'Enter') e.currentTarget.blur()
        if (e.key === 'Escape') setNaming(undefined)
      }}
    />
  )

  const tree = (entries: Entry[], parent: string) => (
    <ul>
      {naming && naming.kind !== 'rename' && naming.parent === parent && <li className="naming-row">{nameInput(naming.kind === 'board' ? 'Untitled' : 'New folder')}</li>}
      {[...entries].sort(compare).map((e) => {
        const renaming = naming?.kind === 'rename' && naming.entry.path === e.path
        const actions = (
          <span className="actions">
            {e.type === 'folder' && (
              <button title="New board in folder" aria-label={`New board in ${e.name}`} onClick={() => setNaming({ kind: 'board', parent: e.path })}>
                <PlusIcon size={13} />
              </button>
            )}
            <button title="Move to trash" aria-label={`Delete ${e.name}`} onClick={() => setConfirming(e.path)}>
              <CloseIcon size={13} />
            </button>
          </span>
        )
        const confirm = confirming === e.path && (
          <div className="confirm">
            <span>Trash “{e.name}”?</span>
            <span className="confirm-actions">
              <button
                className="danger"
                onClick={async () => {
                  setConfirming(undefined)
                  await run('rm', { path: e.path })
                }}
              >
                Delete
              </button>
              <button onClick={() => setConfirming(undefined)}>Cancel</button>
            </span>
          </div>
        )
        if (e.type === 'folder') {
          const isOpen = !collapsed.has(e.path)
          return (
            <li key={e.path} {...dropProps(e.path)} className={dropTarget === e.path ? 'drop' : ''}>
              <div className="row folder" onDoubleClick={() => setNaming({ kind: 'rename', entry: e })}>
                {renaming ? (
                  nameInput(e.name)
                ) : (
                  <button type="button" className="name folder-btn" onClick={() => toggle(e.path)}>
                    <ChevronIcon size={13} open={isOpen} className="chev" />
                    <FolderIcon size={14} className="item-icon" />
                    <span className="label">{e.name}</span>
                  </button>
                )}
                {actions}
              </div>
              {confirm}
              {isOpen && tree(e.children ?? [], e.path)}
            </li>
          )
        }
        return (
          <li key={e.path}>
            <div
              className={`row board ${e.path === current ? 'active' : ''}`}
              draggable={!renaming}
              onDragStart={(ev) => ev.dataTransfer.setData('text/libreta-path', e.path)}
              onDoubleClick={() => setNaming({ kind: 'rename', entry: e })}
            >
              {renaming ? (
                nameInput(e.name)
              ) : (
                <>
                  <a
                    className="name"
                    href={toHash(e.path)}
                    title={`${e.name} · edited ${new Date(e.updated).toLocaleString()}`}
                    onClick={() => {
                      if (window.innerWidth <= 768) onClose()
                    }}
                  >
                    <BoardIcon size={14} className="item-icon" />
                    <span className="label-wrap">
                      <span className="label">{e.name}</span>
                      {words.length > 0 && e.path.includes('/') && <small>{e.path.slice(0, e.path.lastIndexOf('/'))}</small>}
                    </span>
                  </a>
                  <span className="date num">{ago(e.updated)}</span>
                </>
              )}
              {actions}
            </div>
            {confirm}
          </li>
        )
      })}
    </ul>
  )

  return (
    <>
      {open && <div className="sidebar-backdrop" onClick={onClose} />}
      <nav className={`sidebar ${open ? 'open' : 'closed'} ${dropTarget === '' ? 'drop' : ''}`} aria-label="Boards" {...dropProps('')}>
        <div className="top">
          <span className="brand">
            <BrandMark size={18} />
            <span>Libreta</span>
          </span>
          <button className="icon-btn" onClick={onClose} title="Hide sidebar (⌘\)" aria-label="Hide sidebar">
            <SidebarIcon size={15} />
          </button>
        </div>
        <div className="search-wrap">
          <SearchIcon size={14} className="search-icon" />
          <input
            ref={searchBox}
            className="search"
            placeholder="Search boards"
            aria-label="Search boards"
            spellCheck={false}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e: KeyboardEvent<HTMLInputElement>) => {
              if (e.key === 'Escape') {
                setQuery('')
                e.currentTarget.blur()
              }
              if (e.key === 'Enter' && words.length && shown[0]) {
                location.hash = toHash(shown[0].path)
                e.currentTarget.blur()
              }
            }}
          />
          {!query && <kbd className="kbd">{MOD_KEY}</kbd>}
        </div>
        <div className="sidebar-bar">
          <div className="buttons">
            <button onClick={() => setNaming({ kind: 'board', parent: '' })}>
              <PlusIcon size={13} />
              <span>Board</span>
            </button>
            <button onClick={() => setNaming({ kind: 'folder', parent: '' })}>
              <PlusIcon size={13} />
              <span>Folder</span>
            </button>
          </div>
          <span className="sort" role="group" aria-label="Sort boards">
            <button className={sort === 'recent' ? 'on' : ''} aria-pressed={sort === 'recent'} onClick={() => chooseSort('recent')}>
              Recent
            </button>
            <button className={sort === 'az' ? 'on' : ''} aria-pressed={sort === 'az'} onClick={() => chooseSort('az')}>
              A–Z
            </button>
          </span>
        </div>
        {error && <div className="sidebar-error">{error}</div>}
        <div className="tree-scroll">
          {tree(shown, '')}
          {words.length > 0 && !shown.length && <p className="muted hint">No boards match “{query.trim()}”.</p>}
          {!library.length && !naming && <p className="muted hint">No boards yet. Create one above, or let an agent open one.</p>}
        </div>
      </nav>
    </>
  )
}
